/**
 * @file Module de gestion des véhicules
 * @author Manon CATTANEO
 */

const express = require('express');
const router = express.Router();
const db = require('../db');

/**
 * @description Route pour ajouter un véhicule
 * @function vehicules/
 * @param {Object} req - La requête HTTP
 * @param {Object} res - La réponse HTTP
 * @returns {Object} - La réponse JSON avec le message de succès ou d'erreur
 * @throws {Error} - Erreur interne du serveur
 * @example
 * // Ajouter un véhicule
 * POST /api/vehicules
 * {
 *   "utilisateur_id": 1,
 *   "marque": "Toyota",
 *   "modele": "Corolla",
 *   "motorisation": "essence",
 *   "consommation": 6.5
 * }
 */
router.post('/', (req, res) => {
    const { utilisateur_id, marque, modele, motorisation, consommation } = req.body;

    if (!utilisateur_id || !marque || !modele || !motorisation) {
        return res.status(400).json({ error: 'Veuillez remplir tous les champs obligatoires du véhicule.' });
    }

    const query = `
        INSERT INTO vehicules (utilisateur_id, marque, modele, motorisation, consommation) 
        VALUES (?, ?, ?, ?, ?)
    `;

    db.query(query, [utilisateur_id, marque, modele, motorisation, consommation || null], (err, result) => {
        if (err) {
            console.error(err);
            return res.status(500).json({ error: 'Erreur lors de l\'ajout du véhicule.' });
        }
        res.status(201).json({
            message: 'Véhicule ajouté avec succès !',
            vehiculeId: result.insertId
        });
    });
});

/**
 * @description Route pour récupérer les véhicules d'un utilisateur
 * @function vehicules/utilisateur/:id
 * @param {Object} req - La requête HTTP
 * @param {Object} res - La réponse HTTP
 * @returns {Object} - La réponse JSON avec les véhicules de l'utilisateur
 * @throws {Error} - Erreur interne du serveur
 * @example
 * // Récupérer les véhicules d'un utilisateur
 * GET /api/vehicules/utilisateur/1
 */

router.get('/utilisateur/:id', (req, res) => {
    const userId = req.params.id;

    const query = 'SELECT * FROM vehicules WHERE utilisateur_id = ?';
    db.query(query, [userId], (err, results) => {
        if (err) {
            return res.status(500).json({ error: 'Erreur serveur lors de la récupération des véhicules.' });
        }
        res.status(200).json(results);
    });
});

router.put('/:id', (req, res) => {
    const vehiculeId = req.params.id;
    const { marque, modele, motorisation, consommation } = req.body;

    if (!marque || !modele || !motorisation) {
        return res.status(400).json({ error: 'Veuillez remplir tous les champs obligatoires du véhicule.' });
    }

    const query = 'UPDATE vehicules SET marque = ?, modele = ?, motorisation = ?, consommation = ? WHERE id_vehicules = ?';
    db.query(query, [marque, modele, motorisation, consommation || null, vehiculeId], (err, result) => {
        if (err) {
            console.error(err);
            return res.status(500).json({ error: 'Erreur lors de la modification du véhicule.' });
        }
        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Véhicule non trouvé.' });
        }
        res.status(200).json({ message: 'Véhicule modifié avec succès !' });
    });
});

router.delete('/:id', (req, res) => {
    const vehiculeId = req.params.id;

    const query = 'DELETE FROM vehicules WHERE id_vehicules = ?';
    db.query(query, [vehiculeId], (err, result) => {
        if (err) {
            console.error(err);
            if (err.code === 'ER_ROW_IS_REFERENCED_2') {
                return res.status(409).json({
                    error: 'Ce véhicule est lié à un trajet existant et ne peut pas être supprimé.',
                });
            }
            return res.status(500).json({ error: 'Erreur lors de la suppression du véhicule.' });
        }
        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Véhicule non trouvé.' });
        }
        res.status(200).json({ message: 'Véhicule supprimé avec succès !' });
    });
});

module.exports = router;