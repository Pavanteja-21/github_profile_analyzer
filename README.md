# GitHub Profile Analyzer API

A robust backend service built with Node.js, Express, and MySQL that retrieves public user data from the GitHub API, calculates aggregate profile metrics and insights, and stores the results locally in a database.

---

## 🛠️ Tech Stack
- **Runtime Environment:** Node.js (v25+)
- **Framework:** Express.js
- **Database:** MySQL
- **HTTP Client:** Axios (for GitHub API interactions)
- **Driver:** MySQL2 (Promise-based connection pool)

---

## ✨ Features
1. **Automated Schema Provisioning:** The database and required tables are automatically checked and initialized on server start. No manual database creation or SQL importing is required.
2. **Paginated Crawling:** The service crawls all repositories for a user (not just the first page) using API pagination, ensuring analytics accuracy.
3. **Derived Insights:** Computes advanced statistics:
   - Total stars accumulated across all repositories.
   - Total forks across all repositories.
   - Average stars per repository.
   - Most starred repository.
   - Primary language breakdown count (stored dynamically as JSON).
4. **Smart Caching Layer:** Caches profiles in the MySQL database. If requested again within 15 minutes, it serves from the DB to prevent GitHub rate-limiting. A `?force=true` query parameter lets you force-refresh cached data.
5. **Robust Listing Filters:** Supports sorting (by followers, repository count, total stars, date created, etc.), sorting order, and substring filtering by location.

---

## 📁 Project Structure
```text
.
├── .env.example              # Environment variables template
├── .env                      # Application configuration (git ignored)
├── package.json              # Dependencies and scripts config
├── README.md                 # Project documentation
└── src/
    ├── app.js                # Core Express application definition
    ├── server.js             # Server startup and DB init entrypoint
    ├── config/
    │   └── db.js             # MySQL connection pool setup and schema bootloader
    ├── controllers/
    │   └── profileController.js # API Controller logic (CRUD, cache, etc.)
    ├── routes/
    │   └── profileRoutes.js  # Routing paths definition
    └── services/
        └── githubService.js  # GitHub API client and insights engine
```

---

## ⚙️ Installation & Setup

### 1. Clone & Install Dependencies
First, navigate to the project directory and install the necessary dependencies:
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to a new file named `.env`:
```bash
cp .env.example .env
```

Open `.env` and fill in your MySQL credentials:
```ini
PORT=3000
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=your_mysql_username
DB_PASSWORD=your_mysql_password
DB_NAME=github_analyzer

# Optional GITHUB_TOKEN to avoid strict rate limiting (60 reqs/hour unauthenticated)
# Generate a Personal Access Token on GitHub (classic or fine-grained)
GITHUB_TOKEN=your_github_personal_access_token
```

### 3. Run the Application
Start the development server with hot-reloading:
```bash
npm run dev
```

Or start in standard production mode:
```bash
npm start
```

*Note: On startup, the server automatically executes `CREATE DATABASE IF NOT EXISTS github_analyzer` and provisions the `profiles` table.*

---

## 🛰️ API Documentation

### 1. Analyze / Update Profile
Fetches a user profile from GitHub, calculates insights, and stores/updates them in the database.
- **Endpoint:** `POST /api/profiles/:username`
- **Query Parameters:**
  - `force=true` (Optional): Forces a fresh fetch from GitHub, bypassing the 15-minute cache.
- **Example cURL:**
  ```bash
  curl -X POST http://localhost:3000/api/profiles/octocat
  ```
- **Response (200 OK / 201 Created):**
  ```json
  {
    "status": "success",
    "source": "github",
    "data": {
      "id": 1,
      "username": "octocat",
      "name": "The Octocat",
      "avatar_url": "https://avatars.githubusercontent.com/u/583231?v=4",
      "bio": null,
      "location": "San Francisco",
      "blog": "https://github.blog",
      "public_repos": 8,
      "public_gists": 8,
      "followers": 22858,
      "following": 9,
      "github_created_at": "2011-01-25T13:14:36.000Z",
      "github_updated_at": "2026-05-22T06:08:32.000Z",
      "total_stars": 21492,
      "total_forks": 165063,
      "top_languages": {
        "CSS": 1,
        "HTML": 1,
        "Ruby": 1
      },
      "most_starred_repo": "Spoon-Knife",
      "average_stars_per_repo": "2686.50",
      "created_at": "2026-06-06T08:52:12.000Z",
      "updated_at": "2026-06-06T08:52:12.000Z"
    }
  }
  ```

### 2. Fetch Stored Profile List
Retrieves all profiles stored in the local database.
- **Endpoint:** `GET /api/profiles`
- **Query Parameters:**
  - `sortBy` (Optional): Field to sort by. Options: `followers`, `public_repos`, `total_stars`, `created_at`, `updated_at`, `username` (Default: `created_at`).
  - `order` (Optional): Sort order. Options: `ASC` or `DESC` (Default: `DESC`).
  - `location` (Optional): Substring filter for profile location.
- **Example cURL:**
  ```bash
  curl -X GET "http://localhost:3000/api/profiles?sortBy=total_stars&order=DESC&location=San"
  ```
- **Response (200 OK):**
  ```json
  {
    "status": "success",
    "count": 1,
    "data": [
      {
        "id": 1,
        "username": "octocat",
        "name": "The Octocat",
        ...
        "total_stars": 21492,
        "top_languages": {
          "CSS": 1,
          "HTML": 1,
          "Ruby": 1
        }
      }
    ]
  }
  ```

### 3. Fetch Single Stored Profile
Fetches a single profile by username. If the profile does not exist in the database, it automatically initiates GitHub API analysis and creates it on the fly.
- **Endpoint:** `GET /api/profiles/:username`
- **Example cURL:**
  ```bash
  curl -X GET http://localhost:3000/api/profiles/octocat
  ```
- **Response (200 OK):**
  ```json
  {
    "status": "success",
    "source": "database",
    "data": {
      "id": 1,
      "username": "octocat",
      "name": "The Octocat",
      ...
    }
  }
  ```

### 4. Delete Stored Profile
Removes a stored profile from the database.
- **Endpoint:** `DELETE /api/profiles/:username`
- **Example cURL:**
  ```bash
  curl -X DELETE http://localhost:3000/api/profiles/octocat
  ```
- **Response (200 OK):**
  ```json
  {
    "status": "success",
    "message": "Profile for \"octocat\" was deleted successfully."
  }
  ```
