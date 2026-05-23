const mongoose = require('mongoose');
mongoose.connect('mongodb://localhost:27017/labvault');
const User = mongoose.model('User', new mongoose.Schema({}, { strict: false }), 'users');

async function run() {
    const patient = await User.findOne({ role: 'patient' });
    console.log(patient);
    process.exit(0);
}
run();
