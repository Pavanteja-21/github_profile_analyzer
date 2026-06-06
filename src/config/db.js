import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

const dbConfig = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: parseInt(process.env.DB_PORT || '3306', 10),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
};

const dbName = process.env.DB_NAME || 'github_analyzer';

let pool = null;

/**
 * Connects to MySQL, creates the database if it doesn't exist,
 * and initializes the tables.
 */
export async function initializeDatabase() {
  try {
    // 1. Establish a temporary connection without specifying the DB
    const tempConnection = await mysql.createConnection(dbConfig);
    await tempConnection.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\``);
    await tempConnection.end();
    console.log(`Database verified/created: "${dbName}"`);

    // 2. Initialize the connection pool with the DB name
    pool = mysql.createPool({
      ...dbConfig,
      database: dbName,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
    });

    // 3. Create required tables
    await createTables();
  } catch (error) {
    console.error('Failed to initialize database:', error.message);
    throw error;
  }
}

/**
 * Creates the profiles table in the database if it doesn't exist.
 */
async function createTables() {
  const createTableQuery = `
    CREATE TABLE IF NOT EXISTS profiles (
      id INT AUTO_INCREMENT PRIMARY KEY,
      username VARCHAR(255) UNIQUE NOT NULL,
      name VARCHAR(255),
      avatar_url VARCHAR(2083),
      bio TEXT,
      location VARCHAR(255),
      blog VARCHAR(2083),
      public_repos INT DEFAULT 0,
      public_gists INT DEFAULT 0,
      followers INT DEFAULT 0,
      following INT DEFAULT 0,
      github_created_at DATETIME,
      github_updated_at DATETIME,
      
      -- Calculated Insights
      total_stars INT DEFAULT 0,
      total_forks INT DEFAULT 0,
      top_languages JSON,
      most_starred_repo VARCHAR(255),
      average_stars_per_repo DECIMAL(5, 2) DEFAULT 0.00,
      
      -- Metadata
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    );
  `;
  
  await pool.query(createTableQuery);
  console.log('Database table "profiles" initialized successfully.');
}

/**
 * Helper function to run query against connection pool
 */
export async function query(sql, params) {
  if (!pool) {
    throw new Error('Database connection pool is not initialized. Call initializeDatabase() first.');
  }
  const [results] = await pool.query(sql, params);
  return results;
}

export { pool };
