const mongoose = require('mongoose');
mongoose.connect('mongodb://localhost:27017/labvault');

const User = mongoose.model('User', new mongoose.Schema({}, { strict: false }), 'users');
const Report = mongoose.model('Report', new mongoose.Schema({}, { strict: false }), 'reports');
const ReportBiomarker = mongoose.model('ReportBiomarker', new mongoose.Schema({}, { strict: false }), 'reportbiomarkers');

async function run() {
    // 1. Find all patients where doctorAccess includes the given doctorId
    // Let's just find any patient with doctorAccess
    const patients = await User.find({ role: 'patient', doctorAccess: { $exists: true, $ne: [] } }).select('_id');
    const patientIds = patients.map(p => p._id);
    console.log("Patients with doctors:", patientIds.length);

    // 2. Fetch all reports linked to those patients
    const reports = await Report.find({ patientId: { $in: patientIds }, isDeleted: false })
        .sort({ reportDate: -1 })
        .lean();

    const reportIds = reports.map(r => r._id);
    const biomarkers = await ReportBiomarker.find({ reportId: { $in: reportIds } }).lean();

    const biomarkerMap = biomarkers.reduce((acc, b) => {
        const rId = b.reportId.toString();
        if (!acc[rId]) acc[rId] = {};
        acc[rId][b.biomarkerName] = {
            value: b.value,
            unit: b.unit || '',
            min: b.referenceMin,
            max: b.referenceMax,
            isAbnormal: b.isAbnormal,
            severity: b.severity
        };
        return acc;
    }, {});

    const reportsWithData = reports.map(r => {
        return {
            reportName: r.reportName,
            extractedData: biomarkerMap[r._id.toString()] || {}
        };
    });

    console.log(JSON.stringify(reportsWithData.slice(0, 2), null, 2));
    process.exit(0);
}
run();
