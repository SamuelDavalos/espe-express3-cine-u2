const mongoose = require("mongoose");

const Movie = require("../models/movie");
const MovieReview = require("../models/movieReview");

const connectMongo = async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  await Promise.all([Movie.init(), MovieReview.init()]);
  console.log("Connected to MongoDB");
};

module.exports = connectMongo;