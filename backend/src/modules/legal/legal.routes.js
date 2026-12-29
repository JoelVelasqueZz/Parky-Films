const express = require('express');
const router = express.Router();
const { VERSION, EDAD, TERMINOS, PRIVACIDAD } = require('./legal.texts');

router.get('/', (req, res) => res.json({ data: { version: VERSION, edad: EDAD, terminos: TERMINOS, privacidad: PRIVACIDAD } }));

module.exports = router;
