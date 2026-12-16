const jwt = require('jsonwebtoken');

function verifyToken(req, res, next) {
    const authHeader = req.headers.authorization || '';
    const parts = authHeader.split(' ');

    if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1]) {
        return res.status(401).json({ error: 'Authentification requise (token manquant).' });
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
        console.error('JWT_SECRET manquant dans la configuration serveur.');
        return res.status(500).json({ error: 'Erreur de configuration serveur.' });
    }

    try {
        const payload = jwt.verify(parts[1], secret);
        req.user = {
            id: Number(payload.id),
            type_profil: payload.type_profil,
        };
        if (!Number.isFinite(req.user.id) || req.user.id <= 0) {
            return res.status(401).json({ error: 'Token invalide.' });
        }
        next();
    } catch (err) {
        return res.status(401).json({ error: 'Token invalide ou expiré.' });
    }
}

module.exports = { verifyToken };