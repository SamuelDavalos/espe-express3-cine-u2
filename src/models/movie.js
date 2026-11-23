const { Schema, model } = require("mongoose");

const movieSchema = new Schema({
  titulo: {
    type: String,
    trim: true,
    required: [true, "El título es obligatorio"],
    minlength: [2, "El título debe tener al menos dos caracteres"],
    maxlength: [120, "El título admite hasta 120 caracteres"],
  },
  clasificacion: {
    type: String,
    required: [true, "La clasificación es obligatoria"],
    enum: { values: ["ATP", "12+", "15+", "18+"], message: "Clasificación inválida" },
  },
  duracionMin: {
    type: Number,
    required: [true, "La duración es obligatoria"],
    min: [1, "La duración mínima es un minuto"],
    max: [360, "La duración máxima es de 360 minutos"],
    validate: { validator: Number.isInteger, message: "La duración debe ser entera" },
  },
  codigo: {
    type: String,
    required: [true, "El código es obligatorio"],
    match: [/^[A-Z0-9-]{3,60}$/, "El código debe tener de 3 a 60 letras, números o guiones"],
  },
  reparto: {
    type: [{ type: String, trim: true }],
    validate: {
      validator(nombres) {
        return nombres.length >= 1 && nombres.every(Boolean)
          && new Set(nombres.map((nombre) => nombre.toLowerCase())).size === nombres.length;
      },
      message: "Indica al menos un integrante del reparto, sin nombres vacíos ni repetidos",
    },
  },
}, { timestamps: true, toJSON: { virtuals: true } });

movieSchema.virtual("cantidadEnReparto").get(function () {
  return this.reparto?.length ?? 0;
});

movieSchema.pre("validate", function () {
  if (this.codigo) this.codigo = this.codigo.trim().toUpperCase();
});

movieSchema.index({ titulo: 1, _id: 1 });

module.exports = model("Movie", movieSchema);
