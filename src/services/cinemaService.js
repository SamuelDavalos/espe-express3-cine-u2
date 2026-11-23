const mongoose = require("mongoose");
const prisma = require("../db/prisma");
const Movie = require("../models/movie");
const MovieReview = require("../models/movieReview");

const movieFields = ["titulo", "clasificacion", "duracionMin", "codigo", "reparto"];

function fail(statusCode, message) {
  throw Object.assign(new Error(message), { statusCode });
}

function movieId(value) {
  if (typeof value !== "string" || !mongoose.isValidObjectId(value)) {
    fail(400, "El identificador de película es inválido");
  }
  return value.toLowerCase();
}

function ticketId(value) {
  const id = Number(value);
  if (!/^[1-9]\d*$/.test(String(value)) || !Number.isInteger(id) || id > 2147483647) {
    fail(400, "El identificador de entrada es inválido");
  }
  return id;
}

function movieData(body) {
  return Object.fromEntries(movieFields.filter((key) => Object.hasOwn(body, key))
    .map((key) => [key, body[key]]));
}

async function lock(tx, key) {
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${key}::text, 0))`;
}

// Las operaciones cruzadas para una película comparten este bloqueo en PostgreSQL.
function withMovieLock(id, operation) {
  return prisma.$transaction(async (tx) => {
    await lock(tx, `cine:pelicula:${id}`);
    return operation(tx);
  }, { timeout: 45000 });
}

async function checkMovie(id) {
  if (!await Movie.exists({ _id: id })) fail(404, "Película no encontrada");
}

async function ownedTicket(db, id, userId) {
  const ticket = await db.cinemaTicket.findUnique({ where: { id } });
  if (!ticket) fail(404, "Entrada no encontrada");
  if (ticket.userId !== userId) fail(403, "La entrada pertenece a otro usuario");
  return ticket;
}

function createMovie(body) {
  return Movie.create(movieData(body));
}

function listMovies({ q, fields }) {
  if (q !== undefined && (typeof q !== "string" || q.length > 120)) {
    fail(400, "La búsqueda debe ser un texto de hasta 120 caracteres");
  }
  const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const filter = q ? { titulo: new RegExp(escapeRegExp(q), "i") } : {};
  const query = Movie.find(filter).sort({ titulo: 1, _id: 1 });
  if (fields !== undefined) {
    const names = typeof fields === "string" ? fields.split(",").map((name) => name.trim()) : [];
    if (!names.length || names.some((name) => !movieFields.includes(name))) {
      fail(400, "La proyección contiene campos inválidos");
    }
    return query.select(names.join(" ")).lean();
  }
  return query.exec();
}

async function getMovie(id) {
  const movie = await Movie.findById(movieId(id));
  if (!movie) fail(404, "Película no encontrada");
  return movie;
}

async function updateMovie(id, body) {
  const movie = await getMovie(id);
  movie.set(movieData(body));
  return movie.save();
}

async function deleteMovie(rawId) {
  const id = movieId(rawId);
  await withMovieLock(id, async (tx) => {
    await checkMovie(id);
    if (await tx.cinemaTicket.findFirst({ where: { movieId: id }, select: { id: true } })) {
      fail(409, "La película tiene entradas activas");
    }
    await MovieReview.deleteMany({ movieId: id });
    await Movie.deleteOne({ _id: id });
  });
}

async function buyTicket(body, userId) {
  const id = movieId(body.movieId);
  const { funcionAt, sala, asiento } = body;
  const date = new Date(typeof funcionAt === "string" ? funcionAt : NaN);
  if (!Number.isFinite(date.getTime()) || typeof funcionAt !== "string"
      || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00(?:\.000)?(?:Z|[+-]\d{2}:\d{2})$/.test(funcionAt)) {
    fail(400, "La función requiere fecha ISO con zona horaria y precisión de minuto");
  }
  if (!Number.isInteger(sala) || sala < 1 || sala > 20
      || typeof asiento !== "string" || !/^[A-J](?:[1-9]|1\d|20)$/i.test(asiento)) {
    fail(400, "Indica una sala de 1 a 20 y un asiento de A1 a J20");
  }
  const seat = asiento.toUpperCase();
  try {
    return await withMovieLock(id, async (tx) => {
      await lock(tx, `cine:funcion:${sala}:${date.toISOString()}`);
      await checkMovie(id);
      const otherMovie = await tx.cinemaTicket.findFirst({
        where: { sala, funcionAt: date, movieId: { not: id } },
        select: { id: true },
      });
      if (otherMovie) fail(409, "La sala ya tiene otra película en esa función");
      return tx.cinemaTicket.create({
        data: { userId, movieId: id, funcionAt: date, sala, asiento: seat, asientoActivo: seat },
      });
    });
  } catch (error) {
    if (error.code === "P2002") fail(409, "El asiento ya está vendido para esta función");
    throw error;
  }
}

async function listTickets(userId) {
  const tickets = await prisma.cinemaTicket.findMany({
    where: { userId }, orderBy: [{ funcionAt: "desc" }, { id: "desc" }],
  });
  const ids = [...new Set(tickets.map((ticket) => ticket.movieId).filter(Boolean))];
  const movies = ids.length ? await Movie.find({ _id: { $in: ids } }).lean() : [];
  const moviesById = new Map(movies.map((movie) => [String(movie._id), movie]));
  return tickets.map((ticket) => ({ ...ticket, pelicula: moviesById.get(ticket.movieId) ?? null }));
}

async function cancelTicket(rawId, userId) {
  const id = ticketId(rawId);
  const ticket = await ownedTicket(prisma, id, userId);
  if (!ticket.movieId) return;
  await withMovieLock(ticket.movieId, async (tx) => {
    await tx.cinemaTicket.updateMany({
      where: { id, movieId: ticket.movieId },
      data: { movieId: null, asientoActivo: null },
    });
  });
}

async function createReview(body, userId) {
  const id = ticketId(body.ticketId);
  const ticket = await ownedTicket(prisma, id, userId);
  if (!ticket.movieId) fail(409, "La entrada está cancelada");
  try {
    return await withMovieLock(ticket.movieId, async (tx) => {
      const current = await ownedTicket(tx, id, userId);
      if (!current.movieId) fail(409, "La entrada está cancelada");
      await checkMovie(current.movieId);
      return MovieReview.create({
        movieId: current.movieId, ticketId: id, userId, funcionAt: current.funcionAt,
        puntuacion: body.puntuacion, comentario: body.comentario,
      });
    });
  } catch (error) {
    if (error.code === 11000) fail(409, "Ya existe una reseña para esta entrada");
    throw error;
  }
}

async function deleteTicketHistory(rawId, userId) {
  const id = ticketId(rawId);
  const ticket = await ownedTicket(prisma, id, userId);
  if (ticket.movieId || await MovieReview.exists({ ticketId: id })) {
    fail(409, "El historial solo se puede eliminar si la entrada está cancelada y sin reseña");
  }
  await prisma.cinemaTicket.deleteMany({ where: { id, userId, movieId: null } });
}

async function listReviews(rawId) {
  const id = movieId(rawId);
  await checkMovie(id);
  const [resenas, [stats]] = await Promise.all([
    MovieReview.find({ movieId: id }).populate("movieId", "titulo clasificacion")
      .sort({ createdAt: -1, _id: -1 }).lean(),
    MovieReview.aggregate([
      { $match: { movieId: new mongoose.Types.ObjectId(id) } },
      { $group: { _id: null, promedio: { $avg: "$puntuacion" }, cantidad: { $sum: 1 } } },
    ]),
  ]);
  return { resenas, promedio: stats?.promedio ?? null, cantidad: stats?.cantidad ?? 0 };
}

module.exports = {
  createMovie, listMovies, getMovie, updateMovie, deleteMovie,
  buyTicket, listTickets, cancelTicket, deleteTicketHistory, createReview, listReviews,
};
