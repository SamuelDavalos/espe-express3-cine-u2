const { Schema, model } = require("mongoose");

const reviewSchema = new Schema({
  movieId: { type: Schema.Types.ObjectId, ref: "Movie", required: true },
  ticketId: { type: Number, required: true, unique: true },
  userId: { type: Number, required: true },
  funcionAt: { type: Date, required: true },
  puntuacion: {
    type: Number,
    required: [true, "La puntuación es obligatoria"],
    min: [1, "La puntuación mínima es 1"],
    max: [5, "La puntuación máxima es 5"],
    validate: { validator: Number.isInteger, message: "La puntuación debe ser entera" },
  },
  comentario: { type: String, trim: true, maxlength: [500, "El comentario admite hasta 500 caracteres"] },
}, { timestamps: true });

reviewSchema.index({ movieId: 1, createdAt: -1, _id: -1 });

module.exports = model("MovieReview", reviewSchema);
