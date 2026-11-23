const { Router } = require("express");
const auth = require("../middlewares/auth");
const cinema = require("../controllers/cinemaController");

const router = Router();
router.get("/peliculas", cinema.listMovies);
router.post("/peliculas", auth, cinema.createMovie);
router.get("/peliculas/:id", cinema.getMovie);
router.put("/peliculas/:id", auth, cinema.updateMovie);
router.delete("/peliculas/:id", auth, cinema.deleteMovie);
router.get("/peliculas/:id/resenas", cinema.listReviews);
router.post("/resenas", auth, cinema.createReview);
router.post("/entradas", auth, cinema.buyTicket);
router.get("/entradas", auth, cinema.listTickets);
router.delete("/entradas/:id", auth, cinema.cancelTicket);
router.delete("/entradas/:id/historial", auth, cinema.deleteTicketHistory);

router.use((error, req, res, next) => {
  if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
  if (error.name === "ValidationError" || error.name === "CastError") {
    return res.status(400).json({ error: error.message });
  }
  console.error("Error de cine:", error);
  return res.status(500).json({ error: "No se pudo completar la operación de cine" });
});

module.exports = router;
