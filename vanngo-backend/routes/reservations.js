/**
 * @file Module de gestion des réservations de covoiturage
 * @author Manon CATTANEO
 */

const express = require('express');
const router = express.Router();
const db = require('../db');
const { verifyToken } = require('../middleware/auth');

/**
 * @description Route pour effectuer une réservation
 * @function reservations/
 * @param {Object} req - La requête HTTP
 * @param {Object} res - La réponse HTTP
 * @returns {Object} - La réponse JSON avec le message de succès ou d'erreur
 * @throws {Error} - Erreur interne du serveur
 * @example
 * // Effectuer une réservation
 * POST /api/reservations
 * {
 *  "offre_id_offre": 1,
 *  "passager_id": 2
 * }
 */
router.post('/', verifyToken, (req, res) => {
    const passagerId = req.user.id;
    const { offre_id_offre } = req.body;

    if (!offre_id_offre) {
        return res.status(400).json({ error: 'Informations manquantes pour effectuer la réservation.' });
    }

    const checkOfferQuery = 'SELECT conducteur_id, place_disponible FROM offre WHERE id_offre = ?';
    db.query(checkOfferQuery, [offre_id_offre], (err, results) => {
        if (err || results.length === 0) {
            return res.status(404).json({ error: 'Offre introuvable.' });
        }

        const offre = results[0];
        if (Number(offre.conducteur_id) === passagerId) {
            return res.status(403).json({ error: 'Vous ne pouvez pas réserver votre propre trajet.' });
        }

        if (offre.place_disponible <= 0) {
            return res.status(400).json({ error: 'Désolé, il n\'y a plus de place disponible sur cette offre.' });
        }

        const insertQuery = `
            INSERT INTO reservation (offre_id_offre, passager_id, statut, date_resa) 
            VALUES (?, ?, 'attente', NOW())
        `;

        db.query(insertQuery, [offre_id_offre, passagerId], (err, result) => {
            if (err) {
                console.error(err);
                return res.status(500).json({ error: 'Erreur lors de la création de la réservation.' });
            }

            const updateOfferQuery = 'UPDATE offre SET place_disponible = place_disponible - 1 WHERE id_offre = ?';
            db.query(updateOfferQuery, [offre_id_offre], (updateErr) => {
                if (updateErr) {
                    console.error(updateErr);
                }
                res.status(201).json({
                    message: 'Réservation effectuée avec succès (en attente de validation) !',
                    reservationId: result.insertId,
                });
            });
        });
    });
});

/**
 * @description Route pour récupérer les réservations d'un utilisateur
 * @function reservations/utilisateur/:id
 * @param {Object} req - La requête HTTP
 * @param {Object} res - La réponse HTTP
 * @returns {Object} - La réponse JSON avec les réservations de l'utilisateur
 * @throws {Error} - Erreur interne du serveur
 * @example
 * // Récupérer les réservations d'un utilisateur
 * GET /api/reservations/utilisateur/1
 */
router.get('/utilisateur/:id', verifyToken, (req, res) => {
    const userId = Number(req.params.id);
    if (userId !== req.user.id) {
        return res.status(403).json({ error: 'Accès interdit à ces réservations.' });
    }

    const query = `
        SELECT r.*, o.lieu_depart, o.lieu_arrivee, o.date_heure_depart, u.prenom as conducteur_prenom, u.nom as conducteur_nom
        FROM reservation r
        JOIN offre o ON r.offre_id_offre = o.id_offre
        JOIN utilisateur u ON o.conducteur_id = u.id_utilisateur
        WHERE r.passager_id = ?
    `;

    db.query(query, [userId], (err, results) => {
        if (err) {
            console.error(err);
            return res.status(500).json({ error: 'Erreur serveur lors de la récupération des réservations.' });
        }
        res.status(200).json(results);
    });
});

router.delete('/:id', verifyToken, (req, res) => {
    const idReservation = req.params.id;
    const userId = req.user.id;

    db.query(
        'SELECT * FROM reservation WHERE id_reservation = ?',
        [idReservation],
        (errSelect, rows) => {
            if (errSelect) {
                console.error(errSelect);
                return res.status(500).json({ error: 'Erreur lors de la suppression de la réservation.' });
            }
            if (!rows || rows.length === 0) {
                return res.status(404).json({ error: 'Réservation non trouvée.' });
            }

            const resa = rows[0];
            if (Number(resa.passager_id) !== userId) {
                return res.status(403).json({ error: 'Action non autorisée.' });
            }

            const idOffre = resa.offre_id_offre ?? resa.id_offre ?? resa.offres_id_offres;

            db.query('DELETE FROM reservation WHERE id_reservation = ?', [idReservation], (err) => {
                if (err) {
                    console.error(err);
                    return res.status(500).json({ error: 'Erreur lors de la suppression de la réservation.' });
                }

                if (idOffre) {
                    db.query(
                        'UPDATE offre SET place_disponible = place_disponible + 1 WHERE id_offre = ?',
                        [idOffre],
                        (errUpdate) => {
                            if (errUpdate) {
                                console.error(errUpdate);
                            }
                            res.status(200).json({ message: 'Réservation supprimée avec succès !' });
                        }
                    );
                } else {
                    res.status(200).json({ message: 'Réservation supprimée avec succès !' });
                }
            });
        }
    );
});

module.exports = router;