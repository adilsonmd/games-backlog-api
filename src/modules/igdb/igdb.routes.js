import express from 'express';
const router = express.Router();
import IGDBController from './igdb.controller.js';

router.get('/game', IGDBController.searchGame);
router.get('/game/:id/images', IGDBController.getGameImages);
router.post('/resolve-cover/:id', IGDBController.resolveGameCover);
router.get('/play-time/:id', IGDBController.getPlayTimes);

export default router;
