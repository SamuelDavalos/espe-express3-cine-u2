const cinema = require("../services/cinemaService");

exports.createMovie = async (req, res) => res.status(201).json(await cinema.createMovie(req.body ?? {}));
exports.listMovies = async (req, res) => res.json(await cinema.listMovies(req.query));
exports.getMovie = async (req, res) => res.json(await cinema.getMovie(req.params.id));
exports.updateMovie = async (req, res) => res.json(await cinema.updateMovie(req.params.id, req.body ?? {}));
exports.deleteMovie = async (req, res) => {
  await cinema.deleteMovie(req.params.id);
  res.sendStatus(204);
};
exports.buyTicket = async (req, res) => res.status(201).json(await cinema.buyTicket(req.body ?? {}, req.user.id));
exports.listTickets = async (req, res) => res.json(await cinema.listTickets(req.user.id));
exports.cancelTicket = async (req, res) => {
  await cinema.cancelTicket(req.params.id, req.user.id);
  res.sendStatus(204);
};
exports.createReview = async (req, res) => res.status(201).json(await cinema.createReview(req.body ?? {}, req.user.id));
exports.deleteTicketHistory = async (req, res) => {
  await cinema.deleteTicketHistory(req.params.id, req.user.id);
  res.sendStatus(204);
};
exports.listReviews = async (req, res) => res.json(await cinema.listReviews(req.params.id));
