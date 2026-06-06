import axios from 'axios';
import dotenv from 'dotenv';

dotenv.config();

const GITHUB_API_URL = 'https://api.github.com';

const axiosInstance = axios.create({
  baseURL: GITHUB_API_URL,
  headers: {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'github-profile-analyzer-api',
  },
});

// Configure personal access token if available
if (process.env.GITHUB_TOKEN) {
  axiosInstance.defaults.headers.common['Authorization'] = `Bearer ${process.env.GITHUB_TOKEN}`;
  console.log('GitHub Personal Access Token detected and configured for requests.');
} else {
  console.warn('No GITHUB_TOKEN configured. Unauthenticated requests are subject to strict rate limits (60/hr).');
}

/**
 * Fetches user profile from the public GitHub API.
 * 
 * @param {string} username - The github username.
 * @returns {Promise<object>} The profile data object.
 */
export async function fetchGitHubProfile(username) {
  try {
    const response = await axiosInstance.get(`/users/${username}`);
    return response.data;
  } catch (error) {
    if (error.response && error.response.status === 404) {
      const err = new Error(`GitHub user "${username}" not found.`);
      err.status = 404;
      throw err;
    }
    throw error;
  }
}

/**
 * Fetches all public repositories for a user using pagination.
 * 
 * @param {string} username - The github username.
 * @returns {Promise<Array>} List of all repositories.
 */
export async function fetchGitHubRepos(username) {
  let repos = [];
  let page = 1;
  const perPage = 100;

  try {
    while (true) {
      const response = await axiosInstance.get(`/users/${username}/repos`, {
        params: {
          per_page: perPage,
          page: page,
        },
      });

      const pageRepos = response.data;
      if (!pageRepos || pageRepos.length === 0) {
        break;
      }
      repos = repos.concat(pageRepos);
      
      // If the response page has fewer than perPage repos, it's the last page
      if (pageRepos.length < perPage) {
        break;
      }
      page++;
    }
    return repos;
  } catch (error) {
    console.error(`Error fetching repos for ${username}:`, error.message);
    throw error;
  }
}

/**
 * Aggregates statistics and calculates profile insights.
 * 
 * @param {Array} repos - List of repository objects.
 * @returns {object} Calculated insights.
 */
export function calculateInsights(repos) {
  let totalStars = 0;
  let totalForks = 0;
  let mostStarredRepo = null;
  let maxStars = -1;
  const languagesCount = {};

  repos.forEach((repo) => {
    totalStars += repo.stargazers_count || 0;
    totalForks += repo.forks_count || 0;

    // Track most starred repository
    if (repo.stargazers_count > maxStars) {
      maxStars = repo.stargazers_count;
      mostStarredRepo = repo.name;
    }

    // Accumulate primary languages
    if (repo.language) {
      languagesCount[repo.language] = (languagesCount[repo.language] || 0) + 1;
    }
  });

  // Calculate average stars
  const averageStarsPerRepo = repos.length > 0 ? (totalStars / repos.length) : 0;

  return {
    totalStars,
    totalForks,
    mostStarredRepo: mostStarredRepo || 'None',
    averageStarsPerRepo: parseFloat(averageStarsPerRepo.toFixed(2)),
    topLanguages: languagesCount,
  };
}

/**
 * Orchestrator function to fetch profile and repository info and generate a combined result.
 * 
 * @param {string} username - The github username to analyze.
 * @returns {Promise<object>} Combined profile & analytics insights.
 */
export async function analyzeUserProfile(username) {
  const profileData = await fetchGitHubProfile(username);
  const repos = await fetchGitHubRepos(username);
  const insights = calculateInsights(repos);

  // Format dates for MySQL DATETIME representation
  const formatDate = (isoString) => {
    if (!isoString) return null;
    return isoString.replace('T', ' ').replace('Z', '');
  };

  return {
    username: profileData.login,
    name: profileData.name || null,
    avatar_url: profileData.avatar_url || null,
    bio: profileData.bio || null,
    location: profileData.location || null,
    blog: profileData.blog || null,
    public_repos: profileData.public_repos || 0,
    public_gists: profileData.public_gists || 0,
    followers: profileData.followers || 0,
    following: profileData.following || 0,
    github_created_at: formatDate(profileData.created_at),
    github_updated_at: formatDate(profileData.updated_at),
    ...insights,
  };
}
