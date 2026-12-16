/**
- @file Module de gestion de l'historique des trajets et du bilan carbone
- @author Manon CATTANEO
 */
const express = require('express');
const router = express.Router();
const db = require('../db');
const { verifyToken } = require('../middleware/auth');

/**
- @description Fonction pour calculer le CO2 économisé
- @function calculerCo2Economise
- @param {number} distanceKm - La distance en kilomètres
- @param {number} consommationL100 - La consommation en litres pour 100 km
- @param {string} motorisation - Le type de motorisation (essence, diesel, hybride, electrique)
- @param {number} nombreOccupants - Le nombre d'occupants dans le véhicule
- @returns {number} - Le CO2 économisé en kg
 */
function calculerCo2Economise(distanceKm, consommationL100, motorisation, nombreOccupants = 2) {
    const facteursCarburant = {
        essence: 2.3,
        diesel: 2.7,
        hybride: 2.0,
        electrique: 0.2
    };

    const facteur = facteursCarburant[motorisation] || facteursCarburant.essence;

    const litresConsommes = (distanceKm * consommationL100) / 100;

    const co2TotalKg = litresConsommes * facteur;

    const co2EconomiseGlobal = co2TotalKg * (1 - (1 / nombreOccupants));

    return parseFloat(co2EconomiseGlobal.toFixed(1));
}

/**
- @description Route pour ajouter un trajet à l'historique avec calcul de CO2
- @function historique/ajouter
 */
router.post('/', verifyToken, (req, res) => {
    const { reservation_id_reservation, distance_km, nombre_occupants } = req.body;
    const dist = Number(distance_km);

    if (!reservation_id_reservation || !Number.isFinite(dist) || dist <= 0 || dist > 1000) {
        return res.status(400).json({ error: 'Informations invalides pour enregistrer l\'historique.' });
    }

    const queryInfos = `
        SELECT v.consommation, v.motorisation, r.passager_id, o.conducteur_id
        FROM reservation r
        JOIN offre o ON r.offre_id_offre = o.id_offre
        JOIN vehicules v ON o.vehicules_id_vehicules = v.id_vehicules
        WHERE r.id_reservation = ?
    `;

    db.query(queryInfos, [reservation_id_reservation], (err, results) => {
        if (err || results.length === 0) {
            return res.status(404).json({ error: 'Impossible de récupérer les caractéristiques du véhicule pour ce trajet.' });
        }

        const infos = results[0];
        if (Number(infos.passager_id) !== req.user.id && Number(infos.conducteur_id) !== req.user.id) {
            return res.status(403).json({ error: 'Action non autorisée.' });
        }

        const co2Economise = calculerCo2Economise(
            dist,
            infos.consommation || 6.0,
            infos.motorisation || 'essence',
            nombre_occupants || 2
        );

        const insertQuery = `
            INSERT INTO historique (reservation_id_reservation, distance_km, co2_economise, date_realisation) 
            VALUES (?, ?, ?, NOW())
        `;

        db.query(insertQuery, [reservation_id_reservation, dist, co2Economise], (insertErr, result) => {
            if (insertErr) {
                console.error(insertErr);
                return res.status(500).json({ error: 'Erreur lors de l\'enregistrement de l\'historique.' });
            }

            const nouveauStatut = 'validee';
            db.query(
                'UPDATE reservation SET statut = ? WHERE id_reservation = ?',
                [nouveauStatut, reservation_id_reservation],
                (updateErr) => {
                    if (updateErr) {
                        console.error('Erreur mise à jour statut réservation :', updateErr);
                        return res.status(500).json({ error: 'Erreur lors de la mise à jour du statut de la réservation.' });
                    }

                    res.status(201).json({
                        message: 'Trajet enregistré et bilan carbone calculé avec succès !',
                        historiqueId: result.insertId,
                        co2_economise_kg: co2Economise,
                        statut: nouveauStatut,
                    });
                }
            );
        });
    });
});

/**
- @description Route pour récupérer l'historique et les statistiques d'un utilisateur
- @function historique/utilisateur/:id
 */
router.get('/utilisateur/:id', verifyToken, (req, res) => {
    const userId = Number(req.params.id);
    if (userId !== req.user.id) {
        return res.status(403).json({ error: 'Accès interdit à cet historique.' });
    }

    const query = `
        SELECT h.*, r.id_reservation, o.lieu_depart, o.lieu_arrivee 
        FROM historique h
        JOIN reservation r ON h.reservation_id_reservation = r.id_reservation
        JOIN offre o ON r.offre_id_offre = o.id_offre
        WHERE r.passager_id = ? OR o.conducteur_id = ?
    `;

    db.query(query, [userId, userId], (err, results) => {
        if (err) {
            console.error(err);
            return res.status(500).json({ error: 'Erreur serveur lors de la récupération de l\'historique.' });
        }
        res.status(200).json(results);
    });
});

module.exports = router;