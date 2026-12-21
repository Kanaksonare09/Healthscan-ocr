const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { buildVoiceScript } = require('../services/scriptService');

describe('scriptService.buildVoiceScript', () => {
    it('strips markdown formatting and wraps English script with greeting and closing', () => {
        const input = '## Summary\n**Hemoglobin** is 13.5 g/dL.\n- Stay hydrated\n\nSimple Tips For You:\n* Eat leafy greens';
        const script = buildVoiceScript(input, 'en');

        assert.ok(script.startsWith("Hello! I've looked at your recent health report"));
        assert.ok(script.endsWith('Take care!'));
        assert.ok(!script.includes('**'));
        assert.ok(!script.includes('##'));
        assert.ok(script.includes('Here are some simple tips for you.'));
        assert.ok(script.includes('Hemoglobin is 13.5 g/dL.'));
    });

    it('uses localized Hindi greeting and closing when language is "hindi"', () => {
        const script = buildVoiceScript('आपका **Hemoglobin** सामान्य है।', 'hindi');
        assert.ok(script.startsWith('नमस्ते!'));
        assert.ok(script.includes('स्वस्थ रहें!'));
        assert.ok(!script.includes('**'));
    });

    it('falls back to English greeting/closing for unknown language codes', () => {
        const script = buildVoiceScript('All values look normal.', 'fr');
        assert.ok(script.startsWith("Hello! I've looked at your recent health report"));
        assert.ok(script.endsWith('Take care!'));
    });

    it('caps script length at 900 characters for TTS duration limits', () => {
        const longText = 'Your lab result is within the expected reference range. '.repeat(30);
        const script = buildVoiceScript(longText, 'en');
        assert.ok(script.length <= 900);
    });
});
