require("dotenv").config();
const bcrypt = require("bcryptjs");
const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is required.");

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

async function findOrCreateTimeBlock(startTime, endTime) {
  const start = new Date(startTime);
  const end = new Date(endTime);
  const existing = await prisma.timeBlock.findFirst({
    where: { startTime: start, endTime: end },
  });
  if (existing) return existing;
  return prisma.timeBlock.create({ data: { startTime: start, endTime: end } });
}

async function ensureAppointment(date, userId, timeBlockId) {
  const appointmentDate = new Date(date);
  const existing = await prisma.appointment.findFirst({
    where: { date: appointmentDate, userId, timeBlockId },
  });
  if (existing) return existing;
  return prisma.appointment.create({
    data: { date: appointmentDate, userId, timeBlockId },
  });
}

async function main() {
  const [adminHash, userHash] = await Promise.all([
    bcrypt.hash("admin123", 10),
    bcrypt.hash("user123", 10),
  ]);

  const admin = await prisma.user.upsert({
    where: { email: "paulo.galarza@example.com" },
    update: { name: "Paulo Galarza", password: adminHash, role: "ADMIN" },
    create: {
      name: "Paulo Galarza",
      email: "paulo.galarza@example.com",
      password: adminHash,
      role: "ADMIN",
    },
  });
  const user = await prisma.user.upsert({
    where: { email: "julian.galarza@example.com" },
    update: { name: "Julian Galarza", password: userHash, role: "USER" },
    create: {
      name: "Julian Galarza",
      email: "julian.galarza@example.com",
      password: userHash,
      role: "USER",
    },
  });

  const timeBlockOne = await findOrCreateTimeBlock(
    "2026-10-26T09:00:00.000Z",
    "2026-10-26T11:00:00.000Z",
  );
  const timeBlockTwo = await findOrCreateTimeBlock(
    "2026-10-26T10:00:00.000Z",
    "2026-10-26T11:11:00.000Z",
  );

  await ensureAppointment("2026-10-26T09:00:00.000Z", admin.id, timeBlockOne.id);
  await ensureAppointment("2026-10-26T10:00:00.000Z", user.id, timeBlockTwo.id);
  console.log("Seed listo: usuarios, bloques de tiempo y citas.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });