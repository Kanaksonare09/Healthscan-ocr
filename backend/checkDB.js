const mongoose = require('mongoose');
mongoose.connect('mongodb://localhost:27017/labvault');

const reportBiomarkerSchema = new mongoose.Schema({}, { strict: false });
const ReportBiomarker = mongoose.model('ReportBiomarker', reportBiomarkerSchema, 'reportbiomarkers');

async function run() {
    const biomarkers = await ReportBiomarker.find({ reportId: new mongoose.Types.ObjectId("6a10455cf142fe32e26c60ed") }).lean();
    console.log(JSON.stringify(biomarkers, null, 2));
    process.exit(0);
}
run();
