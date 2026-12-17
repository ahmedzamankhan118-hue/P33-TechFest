import mongoose from 'mongoose';
import { makeApp } from '../server/app.js';
import { seed } from '../server/seed.js';

const app = makeApp();
let connection;

export default async function handler(req, res) {
  try {
    if (!connection) {
      connection = mongoose
        .connect(process.env.MONGO_URI, {
          serverSelectionTimeoutMS: 15000
        })
        .then(() => seed())
        .catch(error => {
          connection = null;
          throw error;
        });
    }

    await connection;

    const url = new URL(req.url, 'http://localhost');

    const route =
      url.searchParams.get('__p33route') ||
      req.query?.__p33route;

    if (url.pathname === '/api/handler' && typeof route === 'string') {
      url.pathname = '/api/' + route.replace(/^\/+/, '');
    }

    url.searchParams.delete('__p33route');
    req.url = url.pathname + url.search;

    return new Promise(resolve => {
      res.once('finish', resolve);
      res.once('close', resolve);
      app(req, res);
    });
  } catch (error) {
    console.error('Startup error:', error.message);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({
      error: 'Unable to connect to the festival database.'
    }));
  }
}