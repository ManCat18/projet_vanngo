/**
 * @file Module de gestion des offres de covoiturage
 * @author Manon CATTANEO
 */
const express = require('express');
const router = express.Router();
const db = require('../db');
const { verifyToken } = require('../middleware/auth');

/**
 * @description Route de recherche intelligente d'offres de covoiturage
 * @function offres/recherche
 * @param {string} lieu_depart - Le lieu de départ recherché
 * @param {string} lieu_arrivee - Le lieu d'arrivée recherché
 * @param {string} date_souhaitee - La date souhaitée pour la recherche
 * @param {Object} req - La requête HTTP
 * @param {Object} res - La réponse HTTP
 * @returns {Object} - La réponse JSON avec les résultats de la recherche
 * @throws {Error} - Erreur interne du serveur
 * @example
 * // Rechercher des offres de covoiturage
 * GET /api/offres/recherche?lieu_depart=Paris&lieu_arrivee=Lyon&date_souhaitee=2024-06-15
 */
router.get('/recherche', (req, res) => {
    const { lieu_depart, lieu_arrivee, date_souhaitee } = req.query;

    const query = `
        SELECT o.*, u.prenom, u.nom, v.marque, v.modele,
            ABS(TIMESTAMPDIFF(MINUTE, o.date_heure_depart, ?)) AS ecart_temps_minutes
        FROM offre o
        JOIN utilisateur u ON o.conducteur_id = u.id_utilisateur
        JOIN vehicules v ON o.vehicules_id_vehicules = v.id_vehicules
        WHERE o.lieu_depart LIKE ? 
        AND o.lieu_arrivee LIKE ? 
        AND o.date_heure_depart >= NOW() 
        AND o.place_disponible > 0
        ORDER BY ecart_temps_minutes ASC
        LIMIT 10;
    `;

    const searchValueDepart = `%${lieu_depart || ''}%`;
    const searchValueArrivee = `%${lieu_arrivee || ''}%`;

    const dateFiltre = date_souhaitee || new Date();
    db.query(query, [dateFiltre, searchValueDepart, searchValueArrivee], (err, results) => {
        if (err) {
            console.error(err);
            return res.status(500).json({ error: 'Erreur lors de la recherche des offres.' });
        }
        res.status(200).json(results);
    });
});

/**
 * @description Route pour publier une offre de covoiturage
 * @function offres/publier
 * @param {Object} req - La requête HTTP
 * @param {Object} res - La réponse HTTP
 * @returns {Object} - La réponse JSON avec le message de succès ou d'erreur
 * @throws {Error} - Erreur interne du serveur
 * @example
 * // Publier une offre de covoiturage
 * POST /api/offres
 * {
 *  "conducteur_id": 1,
 *  "vehicules_id_vehicules": 2,
 *  "lieu_depart": "Paris",
 *  "lieu_arrivee": "Lyon",
 *  "date_heure_depart": "2024-06-15 08:00:00",
 *  "place_disponible": 3
 * }
 */
router.post('/', verifyToken, (req, res) => {
    const conducteurId = req.user.id;
    const { vehicules_id_vehicules, lieu_depart, lieu_arrivee, date_heure_depart, place_disponible } = req.body;

    if (!vehicules_id_vehicules || !lieu_depart || !lieu_arrivee || !date_heure_depart || !place_disponible) {
        return res.status(400).json({ error: 'Veuillez remplir tous les champs de l\'offre de covoiturage.' });
    }

    const dateDepart = new Date(String(date_heure_depart).replace(' ', 'T'));
    if (Number.isNaN(dateDepart.getTime())) {
        return res.status(400).json({ error: 'Format de date/heure invalide.' });
    }

    const maintenant = new Date();
    const minuteCible = Math.floor(dateDepart.getTime() / 60000);
    const minuteActuelle = Math.floor(maintenant.getTime() / 60000);
    if (minuteCible < minuteActuelle) {
        return res.status(400).json({ error: 'Impossible de proposer un trajet sur un horaire passé.' });
    }

    db.query(
        'SELECT id_vehicules FROM vehicules WHERE id_vehicules = ? AND utilisateur_id = ?',
        [vehicules_id_vehicules, conducteurId],
        (errVeh, vehRows) => {
            if (errVeh) {
                console.error(errVeh);
                return res.status(500).json({ error: 'Erreur lors de la vérification du véhicule.' });
            }
            if (!vehRows || vehRows.length === 0) {
                return res.status(403).json({ error: 'Véhicule invalide ou non rattaché à votre compte.' });
            }

            const checkDoublon = `
                SELECT id_offre FROM offre
                WHERE conducteur_id = ?
                AND DATE_FORMAT(date_heure_depart, '%Y-%m-%d %H:%i') = DATE_FORMAT(?, '%Y-%m-%d %H:%i')
            `;
            db.query(checkDoublon, [conducteurId, date_heure_depart], (errDup, dupRows) => {
                if (errDup) {
                    console.error(errDup);
                    return res.status(500).json({ error: 'Erreur lors de la vérification du créneau.' });
                }
                if (dupRows && dupRows.length > 0) {
                    return res.status(409).json({ error: 'Vous avez déjà une offre sur cet horaire.' });
                }

                const query = `
                    INSERT INTO offre (conducteur_id, vehicules_id_vehicules, lieu_depart, lieu_arrivee, date_heure_depart, place_disponible) 
                    VALUES (?, ?, ?, ?, ?, ?)
                `;

                db.query(
                    query,
                    [conducteurId, vehicules_id_vehicules, lieu_depart, lieu_arrivee, date_heure_depart, place_disponible],
                    (err, result) => {
                        if (err) {
                            console.error(err);
                            return res.status(500).json({ error: 'Erreur lors de la publication de l\'offre.' });
                        }
                        res.status(201).json({
                            message: 'Offre de covoiturage publiée avec succès !',
                            offreId: result.insertId,
                        });
                    }
                );
            });
        }
    );
});

/**
 * @description Route pour récupérer toutes les offres disponibles 
 * @function offres/
 * @param {Object} req - La requête HTTP
 * @param {Object} res - La réponse HTTP
 * @returns {Object} - La réponse JSON avec les offres disponibles
 * @throws {Error} - Erreur interne du serveur
 * @example
 * // Récupérer toutes les offres disponibles
 * GET /api/offres
 */
router.get('/', (req, res) => {
    const query = `
        SELECT o.*, u.nom, u.prenom, v.marque, v.modele, v.motorisation 
        FROM offre o
        JOIN utilisateur u ON o.conducteur_id = u.id_utilisateur
        JOIN vehicules v ON o.vehicules_id_vehicules = v.id_vehicules
        WHERE o.date_heure_depart >= NOW() AND o.place_disponible > 0
        ORDER BY o.date_heure_depart ASC
    `;

    db.query(query, (err, results) => {
        if (err) {
            console.error(err);
            return res.status(500).json({ error: 'Erreur serveur lors de la récupération des offres.' });
        }
        res.status(200).json(results);
    });
});

router.delete('/:id', verifyToken, (req, res) => {
    const idOffre = req.params.id;
    const userId = req.user.id;

    db.query('SELECT conducteur_id FROM offre WHERE id_offre = ?', [idOffre], (errSelect, rows) => {
        if (errSelect) {
            console.error(errSelect);
            return res.status(500).json({ error: 'Erreur lors de la suppression de l\'offre.' });
        }
        if (!rows || rows.length === 0) {
            return res.status(404).json({ error: 'Offre non trouvée.' });
        }
        if (Number(rows[0].conducteur_id) !== userId) {
            return res.status(403).json({ error: 'Action non autorisée.' });
        }

        db.query('DELETE FROM offre WHERE id_offre = ?', [idOffre], (err) => {
            if (err) {
                console.error(err);
                return res.status(500).json({ error: 'Erreur lors de la suppression de l\'offre.' });
            }
            res.status(200).json({ message: 'Offre supprimée avec succès !' });
        });
    });
});

module.exports = router;