import * as db from '../config/db.js';
import * as githubService from '../services/githubService.js';

const CACHE_EXPIRATION_MS = 15 * 60 * 1000; // 15 minutes cache expiration

/**
 * Helper to fetch a profile from the database by username
 */
async function getProfileFromDb(username) {
  const rows = await db.query('SELECT * FROM profiles WHERE username = ?', [username]);
  return rows.length > 0 ? rows[0] : null;
}

/**
 * Controller to handle POST /api/profiles/:username
 * Fetches data from GitHub (or local cache if fresh), stores it, and returns the result.
 */
export async function analyzeProfile(req, res) {
  const { username } = req.params;
  const force = req.query.force === 'true';

  try {
    // 1. Check if the user is already in our database
    const cachedProfile = await getProfileFromDb(username);

    if (cachedProfile && !force) {
      const timeSinceUpdate = Date.now() - new Date(cachedProfile.updated_at).getTime();
      
      // If cached profile is less than 15 minutes old, return it directly
      if (timeSinceUpdate < CACHE_EXPIRATION_MS) {
        return res.status(200).json({
          status: 'success',
          source: 'cache',
          data: {
            ...cachedProfile,
            // Parse top_languages since it is stored as JSON string / blob in MySQL
            top_languages: typeof cachedProfile.top_languages === 'string' 
              ? JSON.parse(cachedProfile.top_languages) 
              : cachedProfile.top_languages
          }
        });
      }
    }

    // 2. Fetch fresh details and compile insights from GitHub
    console.log(`Fetching profile and repository statistics for GitHub user: ${username}...`);
    const analyzedData = await githubService.analyzeUserProfile(username);

    // 3. Upsert the profile details in MySQL
    const upsertQuery = `
      INSERT INTO profiles (
        username, name, avatar_url, bio, location, blog, public_repos, public_gists, 
        followers, following, github_created_at, github_updated_at, 
        total_stars, total_forks, top_languages, most_starred_repo, average_stars_per_repo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        name = VALUES(name),
        avatar_url = VALUES(avatar_url),
        bio = VALUES(bio),
        location = VALUES(location),
        blog = VALUES(blog),
        public_repos = VALUES(public_repos),
        public_gists = VALUES(public_gists),
        followers = VALUES(followers),
        following = VALUES(following),
        github_created_at = VALUES(github_created_at),
        github_updated_at = VALUES(github_updated_at),
        total_stars = VALUES(total_stars),
        total_forks = VALUES(total_forks),
        top_languages = VALUES(top_languages),
        most_starred_repo = VALUES(most_starred_repo),
        average_stars_per_repo = VALUES(average_stars_per_repo),
        updated_at = CURRENT_TIMESTAMP;
    `;

    const params = [
      analyzedData.username,
      analyzedData.name,
      analyzedData.avatar_url,
      analyzedData.bio,
      analyzedData.location,
      analyzedData.blog,
      analyzedData.public_repos,
      analyzedData.public_gists,
      analyzedData.followers,
      analyzedData.following,
      analyzedData.github_created_at,
      analyzedData.github_updated_at,
      analyzedData.total_stars,
      analyzedData.total_forks,
      JSON.stringify(analyzedData.topLanguages),
      analyzedData.most_starred_repo,
      analyzedData.average_stars_per_repo
    ];

    await db.query(upsertQuery, params);

    // Fetch the stored profile back from the DB to return full metadata (id, timestamps)
    const savedProfile = await getProfileFromDb(analyzedData.username);

    return res.status(cachedProfile ? 200 : 201).json({
      status: 'success',
      source: 'github',
      data: {
        ...savedProfile,
        top_languages: typeof savedProfile.top_languages === 'string'
          ? JSON.parse(savedProfile.top_languages)
          : savedProfile.top_languages
      }
    });

  } catch (error) {
    console.error(`Error analyzing profile "${username}":`, error.message);
    const status = error.status || 500;
    return res.status(status).json({
      status: 'error',
      message: error.message || 'An error occurred while analyzing the profile.'
    });
  }
}

/**
 * Controller to handle GET /api/profiles
 * Fetches all stored analyzed profiles with optional filtering, sorting, and pagination.
 */
export async function getAllProfiles(req, res) {
  try {
    const { sortBy = 'created_at', order = 'DESC', location } = req.query;

    // Sanitize sort parameters to prevent SQL Injection
    const validSortFields = ['followers', 'public_repos', 'total_stars', 'created_at', 'updated_at', 'username'];
    const validOrders = ['ASC', 'DESC'];

    const sanitizedSortBy = validSortFields.includes(sortBy) ? sortBy : 'created_at';
    const sanitizedOrder = validOrders.includes(order.toUpperCase()) ? order.toUpperCase() : 'DESC';

    let sql = 'SELECT * FROM profiles';
    const params = [];

    // Filter by location if specified
    if (location) {
      sql += ' WHERE location LIKE ?';
      params.push(`%${location}%`);
    }

    sql += ` ORDER BY ${sanitizedSortBy} ${sanitizedOrder}`;

    const profiles = await db.query(sql, params);

    // Parse top_languages JSON on each profile
    const formattedProfiles = profiles.map(p => ({
      ...p,
      top_languages: typeof p.top_languages === 'string' 
        ? JSON.parse(p.top_languages) 
        : p.top_languages
    }));

    return res.status(200).json({
      status: 'success',
      count: formattedProfiles.length,
      data: formattedProfiles
    });

  } catch (error) {
    console.error('Error fetching profiles list:', error.message);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve stored profiles.'
    });
  }
}

/**
 * Controller to handle GET /api/profiles/:username
 * Fetches a single profile. If not stored, it triggers analysis and stores it.
 */
export async function getProfileByUsername(req, res) {
  const { username } = req.params;

  try {
    const profile = await getProfileFromDb(username);

    if (profile) {
      return res.status(200).json({
        status: 'success',
        source: 'database',
        data: {
          ...profile,
          top_languages: typeof profile.top_languages === 'string'
            ? JSON.parse(profile.top_languages)
            : profile.top_languages
        }
      });
    }

    // Fallback: If not in database, analyze it right now
    console.log(`Profile for "${username}" not found in database. Initiating analysis...`);
    
    // We can reuse the analyzeProfile logic by invoking it
    return await analyzeProfile(req, res);

  } catch (error) {
    console.error(`Error retrieving single profile "${username}":`, error.message);
    const status = error.status || 500;
    return res.status(status).json({
      status: 'error',
      message: error.message || 'An error occurred while retrieving the profile.'
    });
  }
}

/**
 * Controller to handle DELETE /api/profiles/:username
 * Deletes a stored profile from the database.
 */
export async function deleteProfile(req, res) {
  const { username } = req.params;

  try {
    const profile = await getProfileFromDb(username);

    if (!profile) {
      return res.status(404).json({
        status: 'error',
        message: `Profile for username "${username}" not found in the database.`
      });
    }

    await db.query('DELETE FROM profiles WHERE username = ?', [username]);

    return res.status(200).json({
      status: 'success',
      message: `Profile for "${username}" was deleted successfully.`
    });

  } catch (error) {
    console.error(`Error deleting profile "${username}":`, error.message);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to delete the profile.'
    });
  }
}
