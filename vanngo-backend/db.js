/**
 * @file Module de gestion de la base de données
 * @author Manon CATTANEO
 */

const mysql = require('mysql2');
const path = require('path');

const isTestEnvironment = process.env.NODE_ENV === 'test';
const envFile = isTestEnvironment ? '.env.test' : '.env';

require('dotenv').config({ path: path.resolve(__dirname, envFile), override: false });

/**
 * @description Création de la connexion à la base de données sur le cloud
 * @param {Object} options - Les options de connexion
 * @returns {Object} - La connexion à la base de données
 * @throws {Error} - Erreur de connexion à la base de données
 */
const connection = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || 'secret',
    database: process.env.DB_NAME || 'vanngo_db',
    port: process.env.DB_PORT || 3309,
    connectionLimit: 4, // Respecte la limite des 5 connexions max du plan gratuit Clever Cloud
    waitForConnections: true,
    queueLimit: 0
});

/**
 * @description Connexion à la base de données
 * @param {Object} err - L'erreur de connexion
 * @throws {Error} - Erreur de connexion à la base de données
 */
connection.getConnection((err, conn) => {
    if (err) {
        console.error('Erreur de connexion à la base de données MySQL :', err);
        return;
    }
    console.log('Connecté avec succès à la base de données MySQL Vann\'Go !');
});

module.exports = connection;