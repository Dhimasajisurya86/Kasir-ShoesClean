import app from './app';
import { ensureInitialData } from './lib/bootstrap';

const PORT = Number(process.env.PORT) || 4000;

ensureInitialData()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server berjalan di http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Gagal inisialisasi database awal:', err);
    process.exit(1);
  });
