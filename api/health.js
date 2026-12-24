export default function handler(req, res) {
  res.status(200).json({
    status: "ok",
    app: "MyFinance API",
    message: "Backend funcionando correctamente"
  });
}