const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const fs = require('node:fs');
const { Readable } = require('node:stream');

const aiService = require('../services/aiService');

const SAMPLE_CBC_REPORT = `
COMPLETE BLOOD COUNT (CBC)
Hemoglobin: 10.5 g/dL (Reference: 12.0 - 15.5)
WBC Count: 7200 /mcL (Reference: 4000 - 11000)
Platelets: 240000 /mcL (Reference: 150000 - 450000)
`;

const SAMPLE_LIPID_RESPONSE = {
    biomarkers: [
        {
            name: 'Total Cholesterol',
            value: 235,
            unit: 'mg/dL',
            min: 0,
            max: 200,
            severity: 'Mild',
            interpretation: 'Slightly above desirable range.',
            confidence: 0.96,
        },
        {
            name: 'HDL Cholesterol',
            value: 52,
            unit: 'mg/dL',
            min: 40,
            max: 100,
            severity: 'Normal',
            interpretation: 'Within healthy range.',
            confidence: 0.95,
        },
    ],
    summary: '**Lipid Panel Summary**\nYour total cholesterol is slightly elevated.',
};

describe('aiService.analyzeReportUniversal', () => {
    let originalPost;
    let originalGroqKey;

    beforeEach(() => {
        originalPost = axios.post;
        originalGroqKey = process.env.GROQ_API_KEY;
        process.env.GROQ_API_KEY = 'gsk_test_key_for_unit_tests';
    });

    afterEach(() => {
        axios.post = originalPost;
        if (originalGroqKey === undefined) {
            delete process.env.GROQ_API_KEY;
        } else {
            process.env.GROQ_API_KEY = originalGroqKey;
        }
    });

    it('returns empty biomarkers without calling LLM for blank OCR text', async () => {
        let called = false;
        axios.post = async () => {
            called = true;
            throw new Error('Should not be called');
        };

        const result = await aiService.analyzeReportUniversal('   \n\t  ', 'en');
        assert.equal(called, false);
        assert.deepEqual(result.biomarkers, []);
        assert.equal(result.summary, 'No valid text found in report.');
    });

    it('extracts structured biomarkers and summary from a sample report', async () => {
        let capturedUrl = '';
        let capturedPayload = null;

        axios.post = async (url, payload) => {
            capturedUrl = url;
            capturedPayload = payload;
            return {
                data: {
                    choices: [{ message: { content: JSON.stringify(SAMPLE_LIPID_RESPONSE) } }],
                },
            };
        };

        const result = await aiService.analyzeReportUniversal(SAMPLE_CBC_REPORT, 'en');
        assert.equal(capturedUrl, 'https://api.groq.com/openai/v1/chat/completions');
        assert.equal(capturedPayload.response_format.type, 'json_object');
        assert.ok(capturedPayload.messages[0].content.includes('Hemoglobin: 10.5 g/dL'));

        assert.equal(result.biomarkers.length, 2);
        assert.equal(result.biomarkers[0].name, 'Total Cholesterol');
        assert.equal(result.biomarkers[0].value, 235);
        assert.equal(result.biomarkers[0].severity, 'Mild');
        assert.equal(result.biomarkers[1].name, 'HDL Cholesterol');
        assert.equal(result.biomarkers[1].severity, 'Normal');
        assert.ok(result.summary.includes('Lipid Panel Summary'));
    });

    it('includes Hindi language instruction when language is "hi"', async () => {
        let promptSent = '';
        axios.post = async (_url, payload) => {
            promptSent = payload.messages[0].content;
            return {
                data: {
                    choices: [{ message: { content: JSON.stringify({ biomarkers: [], summary: 'सामान्य रिपोर्ट।' }) } }],
                },
            };
        };

        const result = await aiService.analyzeReportUniversal(SAMPLE_CBC_REPORT, 'hi');
        assert.ok(promptSent.includes('Write the ENTIRE summary in Hindi'));
        assert.equal(result.summary, 'सामान्य रिपोर्ट।');
    });

    it('recovers summary safely when LLM returns malformed JSON', async () => {
        axios.post = async () => ({
            data: {
                choices: [
                    {
                        message: {
                            content: '{ "biomarkers": [bad json, "summary": "Hemoglobin is 10.5 g/dL." }',
                        },
                    },
                ],
            },
        });

        const result = await aiService.analyzeReportUniversal(SAMPLE_CBC_REPORT, 'en');
        assert.deepEqual(result.biomarkers, []);
        assert.equal(result.summary, 'Hemoglobin is 10.5 g/dL.');
    });

    it('normalizes non-array biomarkers field to an empty array', async () => {
        axios.post = async () => ({
            data: {
                choices: [
                    {
                        message: {
                            content: JSON.stringify({ biomarkers: 'invalid', summary: 'Check with your doctor.' }),
                        },
                    },
                ],
            },
        });

        const result = await aiService.analyzeReportUniversal(SAMPLE_CBC_REPORT, 'en');
        assert.deepEqual(result.biomarkers, []);
        assert.equal(result.summary, 'Check with your doctor.');
    });

    it('returns graceful fallback when upstream LLM call fails', async () => {
        axios.post = async () => {
            throw new Error('Request timed out');
        };

        const result = await aiService.analyzeReportUniversal(SAMPLE_CBC_REPORT, 'en');
        assert.deepEqual(result.biomarkers, []);
        assert.ok(result.summary.includes('currently busy'));
    });
});

describe('aiService.extractBiomarkersFromDocument', () => {
    let originalPost;
    let originalCreateReadStream;
    let originalOcrUrl;
    let originalGroqKey;

    beforeEach(() => {
        originalPost = axios.post;
        originalCreateReadStream = fs.createReadStream;
        originalOcrUrl = process.env.OCR_SERVICE_URL;
        originalGroqKey = process.env.GROQ_API_KEY;
        process.env.OCR_SERVICE_URL = 'https://ocr-test.example.com/';
        process.env.GROQ_API_KEY = 'gsk_test_key_for_unit_tests';
    });

    afterEach(() => {
        axios.post = originalPost;
        fs.createReadStream = originalCreateReadStream;
        if (originalOcrUrl === undefined) {
            delete process.env.OCR_SERVICE_URL;
        } else {
            process.env.OCR_SERVICE_URL = originalOcrUrl;
        }
        if (originalGroqKey === undefined) {
            delete process.env.GROQ_API_KEY;
        } else {
            process.env.GROQ_API_KEY = originalGroqKey;
        }
    });

    it('strips trailing slash from OCR_SERVICE_URL and passes extracted text to AI engine', async () => {
        const calledUrls = [];
        fs.createReadStream = () => Readable.from(['dummy file bytes']);

        axios.post = async (url) => {
            calledUrls.push(url);
            if (url.includes('/ocr/process')) {
                return {
                    data: {
                        status: 'success',
                        text: SAMPLE_CBC_REPORT,
                        length: SAMPLE_CBC_REPORT.length,
                    },
                };
            }
            return {
                data: {
                    choices: [{ message: { content: JSON.stringify(SAMPLE_LIPID_RESPONSE) } }],
                },
            };
        };

        const result = await aiService.extractBiomarkersFromDocument('/tmp/sample_report.png');
        assert.equal(calledUrls[0], 'https://ocr-test.example.com/ocr/process');
        assert.equal(calledUrls[1], 'https://api.groq.com/openai/v1/chat/completions');
        assert.equal(result.rawOcrText, SAMPLE_CBC_REPORT);
        assert.equal(result.biomarkers.length, 2);
    });
});
