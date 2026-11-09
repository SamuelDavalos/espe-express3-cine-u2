const mongoose = require('mongoose');

const specialtySchema = new mongoose.Schema({
    name: String,
    code: String,
    description: String,
    durationMinutes: Number,
    createdAt: Date,
});
module.exports = mongoose.model('Specialty', specialtySchema);
