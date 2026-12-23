const express = require("express");

const fetch = (...args) =>
  import("node-fetch").then(({ default: fetch }) => fetch(...args));

const redis = require("redis");

const PORT = process.env.PORT || 5000;

const REDIS_PORT = process.env.REDIS_PORT || 6379;

// Redis v4+ expects a configuration object and requires an explicit connection.
const client = redis.createClient({
  url: `redis://127.0.0.1:${REDIS_PORT}`,
});

const app = express();

function setResponse(username, repos) {
  return `<h2>${username} has ${repos} public repositories</h2>`;
}

async function getRepos(req, res, next) {
  try {
    console.log("Fetching Data");

    const { username } = req.params;

    const response = await fetch(`https://api.github.com/users/${username}`);

    const data = await response.json();

    const repos = data.public_repos;

    // Redis string values are stored as text, and awaiting confirms the write.
    await client.setEx(username, 3600, String(repos));

    res.send(setResponse(username, repos));
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error fetching repositories" });
  }
}

// Cache Middleware
async function cache(req, res, next) {
  try {
    const { username } = req.params;
    const data = await client.get(username);

    if (data !== null) {
      res.send(setResponse(username, data));
      return;
    }

    next();
  } catch (err) {
    next(err);
  }
}

app.get("/repos/:username", cache, getRepos);

async function startServer() {
  // Do not accept HTTP requests until Redis is ready.
  await client.connect();

  app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exitCode = 1;
});
