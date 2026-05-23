const mongoose = require('mongoose');
mongoose.connect('mongodb://localhost:27017/labvault');

const Report = mongoose.model('Report', new mongoose.Schema({}, { strict: false }), 'reports');
const ReportBiomarker = mongoose.model('ReportBiomarker', new mongoose.Schema({}, { strict: false }), 'reportbiomarkers');

async function run() {
    const patientId = new mongoose.Types.ObjectId("6a104346f142fe32e26c601d");
    
    const reports = await Report.find({ patientId })
        .sort({ createdAt: 1 })
        .select('_id reportName testType createdAt fileUrl');

    const biomarkers = await ReportBiomarker.find({ patientId })
        .sort({ testDate: 1 })
        .lean();

    const categoryTrends = {};
    reports.forEach(r => {
        const category = r.testType || 'General';
        const reportBiomarkers = biomarkers.filter(b => b.reportId?.toString() === r._id.toString());
        
        console.log(`Report: ${r.reportName}, Biomarkers found: ${reportBiomarkers.length}`);
        
        if (reportBiomarkers.length === 0) return;

        const scoreWeights = { Normal: 100, Mild: 60, Moderate: 30, Critical: 0 };
        
        const biomarkerScores = reportBiomarkers.map(b => {
            let sev = b.severity;
            if (sev === 'Normal' && b.referenceMin && b.referenceMax) {
                if (b.value < b.referenceMin || b.value > b.referenceMax) {
                    sev = 'Moderate';
                }
            } else if (sev === 'Normal' && b.isAbnormal) {
                sev = 'Moderate';
            }
            console.log(`  - ${b.biomarkerName}: severity=${b.severity}, mappedSev=${sev}, score=${scoreWeights[sev] || 100}`);
            return scoreWeights[sev] || 100;
        });
        
        const rawAverage = biomarkerScores.reduce((a, b) => a + b, 0) / biomarkerScores.length;
        const minScore = Math.min(...biomarkerScores);
        
        const finalScore = Math.round((rawAverage * 0.4) + (minScore * 0.6));
        console.log(`  -> Avg: ${rawAverage}, Min: ${minScore}, Final: ${finalScore}`);

        if (!categoryTrends[category]) categoryTrends[category] = [];
        categoryTrends[category].push({
            date: r.createdAt,
            score: finalScore,
            reportName: r.reportName
        });
    });

    console.log(JSON.stringify(categoryTrends, null, 2));
    process.exit(0);
}
run();
