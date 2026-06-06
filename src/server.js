import dotenv from 'dotenv';
import app from './app.js';
import { initializeDatabase } from './config/db.js';

dotenv.config();

const PORT = process.env.PORT || 3000;

async function startServer() {
  try {
    console.log('Initializing database connection...');
    await initializeDatabase();
    
    app.listen(PORT, () => {
      console.log(`==================================================`);
      console.log(`🚀 Server is successfully running on port ${PORT}`);
      console.log(`🩺 Health check: http://localhost:${PORT}/health`);
      console.log(`📂 Profiles API: http://localhost:${PORT}/api/profiles`);
      console.log(`==================================================`);
    });
  } catch (error) {
    console.error('CRITICAL: Server failed to start due to database initialization failure.');
    process.exit(1);
  }
}

startServer();
