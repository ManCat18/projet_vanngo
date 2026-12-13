import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { Clock, CheckCircle, Leaf, RefreshCw, Trash2 } from 'lucide-react-native';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { reservationsService, historiqueService } from '../services/api';

interface Coordonnees {
    lat: number;
    lon: number;
}

const VANNES_LAT = 47.6582;
const VANNES_LON = -2.7608;

function getReservationId(resa: any): number | null {
    const raw = resa?.id_reservation ?? resa?.id ?? resa?.reservation_id;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : null;
}

function normaliserStatut(statut?: string): string {
    return (statut || 'attente')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();
}

function estEffectuee(statut?: string): boolean {
    const s = normaliserStatut(statut);
    return s === 'effectuee' || s === 'validee' || s === 'terminee';
}

function formaterLibelleStatut(statut?: string): string {
    const s = normaliserStatut(statut);
    if (s === 'effectuee' || s === 'validee' || s === 'terminee') return 'Effectuée';
    if (s === 'confirmee' || s === 'acceptee') return 'Confirmée';
    if (s === 'annulee' || s === 'refusee') return 'Annulée';
    return 'En attente';
}

function distanceVolOiseauKm(a: Coordonnees, b: Coordonnees): number {
    const R = 6371;
    const dLat = ((b.lat - a.lat) * Math.PI) / 180;
    const dLon = ((b.lon - a.lon) * Math.PI) / 180;
    const lat1 = (a.lat * Math.PI) / 180;
    const lat2 = (b.lat * Math.PI) / 180;

    const h =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);

    return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function nettoyerRequeteLieu(lieu: string): string {
    return lieu
        .replace(/\bUBS\b/gi, 'Universite Bretagne Sud')
        .replace(/\s+-\s+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

async function tenterGeocodage(requete: string): Promise<Coordonnees | null> {
    if (!requete) return null;

    try {
        const resBan = await fetch(
            `https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(requete)}&lat=${VANNES_LAT}&lon=${VANNES_LON}&limit=1`
        );
        if (resBan.ok) {
            const dataBan = await resBan.json();
            const coords = dataBan?.features?.[0]?.geometry?.coordinates;
            if (Array.isArray(coords) && coords.length === 2) {
                const point = { lon: Number(coords[0]), lat: Number(coords[1]) };
                if (distanceVolOiseauKm(point, { lat: VANNES_LAT, lon: VANNES_LON }) < 150) {
                    return point;
                }
            }
        }
    } catch {
        // Repli vers Nominatim
    }

    try {
        const resOsm = await fetch(
            `https://nominatim.openstreetmap.org/search?format=json&countrycodes=fr&limit=1&q=${encodeURIComponent(requete)}`,
            {
                headers: {
                    'User-Agent': 'VannGo-App/1.0',
                },
            }
        );
        if (resOsm.ok) {
            const dataOsm = await resOsm.json();
            if (Array.isArray(dataOsm) && dataOsm.length > 0) {
                return {
                    lat: Number(dataOsm[0].lat),
                    lon: Number(dataOsm[0].lon),
                };
            }
        }
    } catch {
        return null;
    }

    return null;
}

async function geocoderLieu(lieu: string): Promise<Coordonnees | null> {
    const brut = lieu.trim();
    if (!brut) return null;

    const nettoye = nettoyerRequeteLieu(brut);
    const candidats = Array.from(
        new Set([
            `${nettoye}, Vannes`,
            `${nettoye}, 56000 Vannes`,
            nettoye,
            brut,
        ])
    );

    for (const candidat of candidats) {
        const coords = await tenterGeocodage(candidat);
        if (coords) return coords;
    }

    return null;
}

async function calculerDistanceReelleKm(lieuDepart?: string, lieuArrivee?: string): Promise<number> {
    if (!lieuDepart?.trim() || !lieuArrivee?.trim()) {
        throw new Error('Lieu de départ ou d’arrivée manquant pour le calcul de distance.');
    }

    const [origine, destination] = await Promise.all([
        geocoderLieu(lieuDepart),
        geocoderLieu(lieuArrivee),
    ]);

    if (!origine || !destination) {
        throw new Error('Impossible de géocoder le point de départ ou d’arrivée.');
    }

    const urlOsrm = `https://router.project-osrm.org/route/v1/driving/${origine.lon},${origine.lat};${destination.lon},${destination.lat}?overview=false`;
    const resRoute = await fetch(urlOsrm);

    if (!resRoute.ok) {
        throw new Error('Erreur lors du calcul d’itinéraire routier.');
    }

    const dataRoute = await resRoute.json();
    const distanceMetres = dataRoute?.routes?.[0]?.distance;

    if (typeof distanceMetres !== 'number' || !Number.isFinite(distanceMetres)) {
        throw new Error('Distance routière introuvable.');
    }

    return Number((distanceMetres / 1000).toFixed(1));
}

export function MesReservationsSection() {
    const { user } = useAuth();
    const [reservations, setReservations] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [validatingId, setValidatingId] = useState<number | null>(null);
    const [deletingId, setDeletingId] = useState<number | null>(null);

    const userId = user?.id_utilisateur ?? (user as any)?.id;
    const listeReservations = Array.isArray(reservations) ? reservations : [];

    const chargerReservations = useCallback(async () => {
        if (!userId) return;
        setLoading(true);
        try {
            const res = await reservationsService.getByUser(userId);
            const data = Array.isArray(res?.data)
                ? res.data
                : Array.isArray(res?.data?.data)
                    ? res.data.data
                    : [];
            setReservations(data);
        } catch (e) {
            console.error('Erreur chargement réservations :', e);
        } finally {
            setLoading(false);
        }
    }, [userId]);

    useEffect(() => {
        chargerReservations();
    }, [chargerReservations]);

    useFocusEffect(
        useCallback(() => {
            chargerReservations();
        }, [chargerReservations])
    );

    const validerTrajetRealise = async (resa: any) => {
        const idReservation = getReservationId(resa);
        if (!idReservation || validatingId !== null || deletingId !== null) return;

        setValidatingId(idReservation);
        try {
            const distanceReelleKm = await calculerDistanceReelleKm(
                resa?.lieu_depart,
                resa?.lieu_arrivee
            );

            await historiqueService.creer({
                reservation_id_reservation: idReservation,
                distance_km: distanceReelleKm,
            });

            setReservations((prev) =>
                prev.map((item) => {
                    const itemId = getReservationId(item);
                    return itemId === idReservation
                        ? { ...item, statut: 'effectuee' }
                        : item;
                })
            );

            Alert.alert(
                'Trajet validé !',
                `Distance réelle : ${distanceReelleKm} km. Ton économie de CO₂ a été ajoutée à ton tableau de bord Impact.`
            );
            await chargerReservations();
        } catch (e: any) {
            Alert.alert(
                'Calcul ou validation impossible',
                e?.message || 'Trajet déjà comptabilisé ou erreur serveur.'
            );
        } finally {
            setValidatingId(null);
        }
    };

    function supprimerReservation(resa: any) {
        const idReservation = getReservationId(resa);
        if (!idReservation || deletingId !== null || validatingId !== null) return;

        Alert.alert(
            'Confirmer la suppression',
            'Es-tu sûr de vouloir supprimer cette réservation ?',
            [
                {
                    text: 'Annuler',
                    style: 'cancel',
                },
                {
                    text: 'Supprimer',
                    style: 'destructive',
                    onPress: async () => {
                        setDeletingId(idReservation);
                        try {
                            await reservationsService.supprimer(idReservation);
                            setReservations((prev) =>
                                prev.filter((item) => getReservationId(item) !== idReservation)
                            );
                            Alert.alert(
                                'Réservation supprimée',
                                'La réservation a été supprimée avec succès.'
                            );
                        } catch (e: any) {
                            console.error('Erreur suppression réservation :', e?.response?.data || e);
                            const messageErreur =
                                e?.response?.data?.error ||
                                'Impossible de supprimer la réservation.';
                            Alert.alert('Erreur', messageErreur);
                        } finally {
                            setDeletingId(null);
                        }
                    },
                },
            ]
        );
    }

    if (!userId) return null;

    return (
        <View className="mb-6">
            <View className="flex-row items-center justify-between mb-3">
                <Text className="text-[18px] font-bold text-[#0F172A]">
                    Mes réservations
                </Text>
                <TouchableOpacity
                    onPress={chargerReservations}
                    className="bg-white border border-[#E2E8F0] px-3 py-1.5 rounded-xl flex-row items-center gap-1.5"
                >
                    <RefreshCw color="#0F172A" size={13} strokeWidth={2.2} />
                    <Text className="text-xs font-bold text-[#0F172A]">Actualiser</Text>
                </TouchableOpacity>
            </View>

            {loading && listeReservations.length === 0 ? (
                <View className="bg-white border border-[#E2E8F0] rounded-2xl p-4 items-center">
                    <ActivityIndicator color="#15803D" />
                </View>
            ) : listeReservations.length === 0 ? (
                <View className="bg-white border border-[#E2E8F0] rounded-2xl p-4">
                    <Text className="text-xs text-[#64748B]">
                        Aucune réservation trouvée pour ce compte.
                    </Text>
                </View>
            ) : (
                listeReservations.map((resa, index) => {
                    const resaId = getReservationId(resa);
                    const dejaEffectuee = estEffectuee(resa?.statut);
                    const estEnCoursValidation = resaId !== null && validatingId === resaId;
                    const estEnCoursSuppression = resaId !== null && deletingId === resaId;
                    const actionEnCours = estEnCoursValidation || estEnCoursSuppression;

                    return (
                        <View
                            key={resaId != null ? String(resaId) : `reservation-${index}`}
                            className="bg-white border border-[#E2E8F0] rounded-2xl p-4 mb-3"
                        >
                            <View className="flex-row items-center justify-between mb-2">
                                <Text className="text-[15px] font-bold text-[#0F172A] flex-1 pr-2">
                                    {resa.lieu_depart || 'Départ'} {'>'} {resa.lieu_arrivee || 'Tohannic'}
                                </Text>
                                <View className="flex-row items-center gap-2">
                                    <View className="bg-[#DCFCE7] px-2.5 py-1 rounded-lg flex-row items-center gap-1">
                                        {dejaEffectuee ? (
                                            <CheckCircle color="#15803D" size={12} />
                                        ) : (
                                            <Clock color="#15803D" size={12} />
                                        )}
                                        <Text className="text-[#15803D] font-bold text-[11px]">
                                            {formaterLibelleStatut(resa?.statut)}
                                        </Text>
                                    </View>

                                    <TouchableOpacity
                                        onPress={() => supprimerReservation(resa)}
                                        disabled={actionEnCours || resaId === null}
                                        accessibilityLabel="Supprimer la réservation"
                                        className="bg-[#FEF2F2] border border-[#FECACA] p-2 rounded-lg"
                                    >
                                        {estEnCoursSuppression ? (
                                            <ActivityIndicator size="small" color="#DC2626" />
                                        ) : (
                                            <Trash2 color="#DC2626" size={14} strokeWidth={2.2} />
                                        )}
                                    </TouchableOpacity>
                                </View>
                            </View>

                            {dejaEffectuee ? (
                                <View className="mt-2 bg-[#F8FAFC] border border-[#E2E8F0] py-2.5 rounded-xl flex-row items-center justify-center gap-1.5">
                                    <CheckCircle color="#15803D" size={14} strokeWidth={2.2} />
                                    <Text className="text-[#15803D] font-bold text-xs">
                                        Trajet effectué et comptabilisé
                                    </Text>
                                </View>
                            ) : (
                                <TouchableOpacity
                                    onPress={() => validerTrajetRealise(resa)}
                                    disabled={actionEnCours || resaId === null}
                                    className="mt-2 bg-[#15803D] py-2.5 rounded-xl flex-row items-center justify-center gap-1.5"
                                >
                                    <Leaf color="#FFFFFF" size={14} strokeWidth={2.2} />
                                    <Text className="text-white font-bold text-xs">
                                        {estEnCoursValidation
                                            ? 'Calcul et validation...'
                                            : 'Marquer comme effectué (+CO₂)'}
                                    </Text>
                                </TouchableOpacity>
                            )}
                        </View>
                    );
                })
            )}
        </View>
    );
}