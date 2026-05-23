const mongoose = require('mongoose');
mongoose.connect('mongodb://localhost:27017/labvault');

const reportSchema = new mongoose.Schema({}, { strict: false });
const Report = mongoose.model('Report', reportSchema, 'reports');

async function run() {
    const reports = await Report.find().sort({createdAt: -1}).limit(10).lean();
    console.log(JSON.stringify(reports, null, 2));
    process.exit(0);
}
run();
