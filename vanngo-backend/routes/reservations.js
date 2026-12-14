/**
 * @file Module de gestion des réservations de covoiturage
 * @author Manon CATTANEO
 */

const express = require('express');
const router = express.Router();
const db = require('../db');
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
router.post('/', (req, res) => {
    const { offre_id_offre, passager_id } = req.body;

    if (!offre_id_offre || !passager_id) {
        return res.status(400).json({ error: 'Informations manquantes pour effectuer la réservation.' });
    }

    const checkOfferQuery = 'SELECT place_disponible FROM offre WHERE id_offre = ?';
    db.query(checkOfferQuery, [offre_id_offre], (err, results) => {
        if (err || results.length === 0) {
            return res.status(404).json({ error: 'Offre introuvable.' });
        }

        const places = results[0].place_disponible;
        if (places <= 0) {
            return res.status(400).json({ error: 'Désolé, il n\'y a plus de place disponible sur cette offre.' });
        }

        const insertQuery = `
            INSERT INTO reservation (offre_id_offre, passager_id, statut, date_resa) 
            VALUES (?, ?, 'attente', NOW())
        `;

        db.query(insertQuery, [offre_id_offre, passager_id], (err, result) => {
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
                    reservationId: result.insertId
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
router.get('/utilisateur/:id', (req, res) => {
    const userId = req.params.id;

    const query = `
        r.*, o.lieu_depart, o.lieu_arrivee, o.date_heure_depart, u.prenom as conducteur_prenom, u.nom as conducteur_nom
        FROM reservation r
        JOIN offre o ON r.offre_id_offre = o.id_offre
        JOIN utilisateur u ON o.conducteur_id = u.id_utilisateur
        WHERE r.passager_id = ?
    `;

    db.query(`SELECT ${query}`, [userId], (err, results) => {
        if (err) {
            console.error(err);
            return res.status(500).json({ error: 'Erreur serveur lors de la récupération des réservations.' });
        }
        res.status(200).json(results);
    });
});

router.delete('/:id', (req, res) => {
    const idReservation = req.params.id;
    if (!Number.isFinite(idReservation) || idReservation <= 0) {
        return res.status(400).json({ error: 'Identifiant de réservation invalide.' });
    }

    // 1. Récupérer la réservation pour connaître l'offre associée
    db.query(
        'SELECT * FROM reservation WHERE id_reservation = ?',
        [idReservation],
        (errSelect, rows) => {
            if (errSelect) {
                console.error(errSelect);
                return res.status(500).json({ error: 'Erreur lors de la recherche de la réservation.' });
            }
            if (!rows || rows.length === 0) {
                return res.status(404).json({ error: 'Réservation non trouvée.' });
            }

            const resa = rows[0];
            // Adapte ici si ta colonne FK porte un autre nom dans la table `reservation`
            const idOffre = resa.offre_id_offre ?? resa.id_offre ?? resa.offres_id_offres;

            // 2. Supprimer la réservation
            db.query(
                'DELETE FROM reservation WHERE id_reservation = ?',
                [idReservation],
                (errDelete, result) => {
                    if (errDelete) {
                        console.error(errDelete);
                        return res.status(500).json({ error: 'Erreur lors de la suppression de la réservation.' });
                    }
                    if (!result || result.affectedRows === 0) {
                        return res.status(404).json({ error: 'Réservation non trouvée.' });
                    }

                    // 3. Libérer 1 place dans l'offre associée
                    if (idOffre) {
                        db.query(
                            'UPDATE offre SET place_disponible = place_disponible + 1 WHERE id_offre = ?',
                            [idOffre],
                            (errUpdate) => {
                                if (errUpdate) {
                                    console.error('Erreur libération place offre :', errUpdate);
                                    return res.status(500).json({
                                        error: 'Réservation supprimée, mais erreur lors de la mise à jour des places.',
                                    });
                                }
                                return res.status(200).json({
                                    message: 'Réservation supprimée avec succès et place libérée !',
                                    id_reservation: idReservation,
                                    id_offre: idOffre,
                                    statut: 'annulee',
                                });
                            }
                        );
                    } else {
                        return res.status(200).json({
                            message: 'Réservation supprimée avec succès !',
                            statut: 'annulee',
                            id_reservation: idReservation,
                        });
                    }
                }
            );
        }
    );
});

module.exports = router;