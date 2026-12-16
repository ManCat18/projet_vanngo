import axios from 'axios';
import { getAuthToken } from '../context/AuthContext';

const API_URL =
    process.env.EXPO_PUBLIC_API_URL

export const api = axios.create({
    baseURL: API_URL,
    timeout: 15000,
    headers: {
        'Content-Type': 'application/json',
    },
});

api.interceptors.request.use(async (config) => {
    const token = await getAuthToken();
    if (token) {
        config.headers = config.headers ?? {};
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

export interface NouvelleOffrePayload {
    conducteur_id: number;
    vehicules_id_vehicules: number;
    lieu_depart: string;
    lieu_arrivee: string;
    date_heure_depart: string;
    place_disponible: number;
}

export const authService = {
    login: (email_univ: string, mdp: string) =>
        api.post('/auth/login', { email_univ, mdp }),
    register: (data: {
        nom: string;
        prenom: string;
        email_univ: string;
        mdp: string;
        type_profil: 'conducteur' | 'passager';
    }) => api.post('/auth/register', data),
};

export const offresService = {
    getAll: () => api.get('/offres'),
    rechercher: (depart: string, arrivee: string, heure: string) =>
        api.get('/offres/recherche', { params: { depart, arrivee, heure } }),
    publier: (data: NouvelleOffrePayload) => api.post('/offres', data),
    supprimer: (idOffre: number) => api.delete(`/offres/${idOffre}`),
};

export const reservationsService = {
    reserver: (offre_id_offre: number, passager_id: number) =>
        api.post('/reservations', { offre_id_offre, passager_id }),
    getByUser: (id: number) => api.get(`/reservations/utilisateur/${id}`),
    supprimer: (idReservation: number) => api.delete(`/reservations/${idReservation}`),
};

export const historiqueService = {
    getByUser: (id: number) => api.get(`/historique/utilisateur/${id}`),
    creer: (data: { reservation_id_reservation: number; distance_km: number }) =>
        api.post('/historique', data),
};

export const utilisateurService = {
    update: (
        id: number,
        data: { nom: string; prenom: string; type_profil: 'conducteur' | 'passager' }
    ) => api.put(`/utilisateurs/${id}`, data),
};

export const vehiculesService = {
    getByUser: (id: number) => api.get(`/vehicules/utilisateur/${id}`),
    ajouter: (data: {
        utilisateur_id: number;
        marque: string;
        modele: string;
        motorisation: 'essence' | 'diesel' | 'hybride' | 'electrique';
        consommation: number;
    }) => api.post('/vehicules', data),
    modifier: (
        idVehicule: number,
        data: Partial<{
            marque: string;
            modele: string;
            motorisation: 'essence' | 'diesel' | 'hybride' | 'electrique';
            consommation: number;
        }>
    ) => api.put(`/vehicules/${idVehicule}`, data),
    supprimer: (idVehicule: number) => api.delete(`/vehicules/${idVehicule}`),
};