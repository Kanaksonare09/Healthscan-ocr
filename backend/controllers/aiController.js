const axios = require('axios');
const ReportAiAnalysis = require('../models/ReportAiAnalysis');
const ReportBiomarker = require('../models/ReportBiomarker');
const Report = require('../models/Report');

/**
 * POST /api/ai/ask
 * Accepts { reportId, question, history[] } and returns an AI answer
 * grounded in the patient's actual report data.
 */
exports.askAI = async (req, res) => {
    try {
        const { reportId, question, history = [] } = req.body;

        if (!question?.trim()) {
            return res.status(400).json({ message: 'Question is required.' });
        }

        // --- Build context from the patient's report ---
        let contextBlock = '';

        if (reportId) {
            const [report, analysis, biomarkers] = await Promise.all([
                Report.findById(reportId).lean(),
                ReportAiAnalysis.findOne({ reportId }).lean(),
                ReportBiomarker.find({ reportId }).lean()
            ]);

            if (report) {
                contextBlock += `Report Name: ${report.reportName || 'Unknown'}\n`;
                contextBlock += `Test Type: ${report.testType || 'Unknown'}\n`;
            }
            if (analysis?.summaryEn) {
                contextBlock += `\nAI Summary:\n${analysis.summaryEn}\n`;
            }
            if (biomarkers.length > 0) {
                contextBlock += `\nExtracted Biomarkers:\n`;
                biomarkers.forEach(b => {
                    contextBlock += `- ${b.biomarkerName}: ${b.value} ${b.unit || ''}`
                        + (b.referenceMin != null ? ` (ref: ${b.referenceMin}–${b.referenceMax})` : '')
                        + ` → ${b.severity}`
                        + (b.interpretation ? ` | ${b.interpretation}` : '')
                        + '\n';
                });
            }
        } else if (req.user && (req.user.id || req.user._id)) {
            const patientId = req.user.id || req.user._id;
            const reports = await Report.find({ patientId }).sort({ uploadDate: -1 }).lean();
            if (reports.length > 0) {
                const reportIds = reports.map(r => r._id);
                const [analyses, allBiomarkers] = await Promise.all([
                    ReportAiAnalysis.find({ reportId: { $in: reportIds } }).lean(),
                    ReportBiomarker.find({ reportId: { $in: reportIds } }).lean()
                ]);

                contextBlock += `PATIENT MEDICAL HISTORY (${reports.length} Reports):\n\n`;
                reports.forEach(report => {
                    contextBlock += `--- Report: ${report.reportName || 'Unknown'} (${report.testType || 'Unknown'}) ---\n`;
                    const rAnalysis = analyses.find(a => a.reportId.toString() === report._id.toString());
                    const rBiomarkers = allBiomarkers.filter(b => b.reportId.toString() === report._id.toString());

                    if (rAnalysis?.summaryEn) {
                        contextBlock += `Summary: ${rAnalysis.summaryEn}\n`;
                    }
                    
                    const abnormalMarkers = rBiomarkers.filter(b => b.severity && b.severity !== 'Normal');
                    if (abnormalMarkers.length > 0) {
                        contextBlock += `Abnormal/Critical Markers:\n`;
                        abnormalMarkers.forEach(b => {
                            contextBlock += `- ${b.biomarkerName}: ${b.value} ${b.unit || ''} → ${b.severity}\n`;
                        });
                    }
                    contextBlock += '\n';
                });
            } else {
                contextBlock += "The patient has no uploaded medical reports yet.";
            }
        }

        // --- Build conversation messages for Llama ---
        const systemPrompt = `You are LabVault AI, a helpful and empathetic medical assistant.
You are answering a patient's questions about their medical history and reports.
Always be warm, clear, and non-alarming. Use simple language — avoid jargon.
Format your response using bullet points for readability and keep it extremely user-friendly.
Never diagnose. Always recommend consulting a doctor for serious concerns.
${contextBlock ? `\nPATIENT'S CONTEXT DATA:\n${contextBlock}` : ''}
Answer ONLY based on the context provided. If something is not in the context, say you don't have that information.`;

        const messages = [
            { role: 'system', content: systemPrompt },
            // Include recent history (max last 6 messages to stay within token limit)
            ...history.slice(-6).map((h) => ({
                role: h.role,
                content: h.content
            })),
            { role: 'user', content: question.trim() }
        ];

        console.log(`[Ask AI] Question: "${question}" | reportId: ${reportId || 'none'}`);

        const response = await axios.post('http://127.0.0.1:11434/v1/chat/completions', {
            model: 'llama3.2',
            messages,
            temperature: 0.4,
            max_tokens: 400,
            stream: false
        }, {
            headers: { 'Content-Type': 'application/json' },
            timeout: 60000
        });

        const answer = response.data.choices?.[0]?.message?.content?.trim()
            || 'I could not generate an answer. Please try again.';

        console.log(`[Ask AI] Answer generated (${answer.length} chars)`);
        res.status(200).json({ answer });

    } catch (error) {
        console.error('[Ask AI Error]', error.message);
        res.status(500).json({
            message: 'AI is currently unavailable. Please ensure Ollama is running.'
        });
    }
};
