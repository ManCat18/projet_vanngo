import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { View, Text, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { Clock, CheckCircle, Leaf, RefreshCw, Trash2 } from 'lucide-react-native';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { reservationsService, historiqueService } from '../services/api';

interface Coordonnees {
    lat: number;
    lon: number;
    libelle?: string;
}

interface GeoplateformeFeature {
    geometry?: {
        coordinates?: number[];
    };
    properties?: {
        score?: number;
        label?: string;
        name?: string;
        city?: string;
        postcode?: string;
        type?: string;
    };
}

const GEOCODAGE_URL = 'https://data.geopf.fr/geocodage/search';
const OSRM_URL = 'https://router.project-osrm.org/route/v1/driving';
const SCORE_GEOCODAGE_MINIMUM = 0.35;
const DELAI_MAXIMUM_MS = 15000;

function getReservationId(resa: any): number | null {
    const raw = resa?.id_reservation ?? resa?.id ?? resa?.reservation_id;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : null;
}

function getRawDateHeureReservation(resa: any): string {
    return String(
        resa?.date_heure_depart ??
        resa?.date_depart ??
        resa?.date_heure ??
        resa?.date_reservation ??
        resa?.date ??
        ''
    );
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

function nettoyerRequeteLieu(lieu: string): string {
    return lieu
        .replace(/\bUBS\b/gi, 'Université Bretagne Sud')
        .replace(/\s+-\s+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

/** Effectue une requête avec un délai maximal, compatible React Native. */
async function fetchAvecTimeout(url: string): Promise<Response> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), DELAI_MAXIMUM_MS);

    try {
        return await fetch(url, { signal: controller.signal });
    } catch (error: any) {
        if (error?.name === 'AbortError') {
            throw new Error('Le service de calcul met trop de temps à répondre. Réessaie dans quelques instants.');
        }
        throw error;
    } finally {
        clearTimeout(timeout);
    }
}

/**
 * Déduit un contexte géographique à partir d'un lieu suffisamment explicite.
 * Le code département est transmis à l'API IGN (depcode) : cela évite qu'un
 * libellé générique comme « P+R Ouest » soit associé à un homonyme outre-mer.
 */
function detecterContexteGeographique(lieu: string): { ville: string; departement: string } | null {
    const texte = nettoyerRequeteLieu(lieu).toLowerCase();

    // Les lieux VannGo les plus courants, dont les campus UBS.
    const contextes: Array<{ motif: RegExp; ville: string; departement: string }> = [
        { motif: /\b(ubs|universite bretagne sud|campus tohannic|ensibs)\b/i, ville: 'Vannes', departement: '56' },
        { motif: /\b(vannes|sene|séné|arradon|saint[- ]ave|theix|muzillac|auray|ploermel|pontivy)\b/i, ville: 'Vannes', departement: '56' },
        { motif: /\b(brest|quimper|morlaix|concarneau|landerneau)\b/i, ville: 'Brest', departement: '29' },
        { motif: /\b(rennes|saint[- ]malo|fougeres|vitr[eé])\b/i, ville: 'Rennes', departement: '35' },
        { motif: /\b(lorient|h[eé]n[eé]bont|lanester|qu[eé]ven)\b/i, ville: 'Lorient', departement: '56' },
        { motif: /\b(nantes|saint[- ]nazaire)\b/i, ville: 'Nantes', departement: '44' },
        { motif: /\b(angers|cholet)\b/i, ville: 'Angers', departement: '49' },
        { motif: /\b(caen)\b/i, ville: 'Caen', departement: '14' },
    ];

    for (const contexte of contextes) {
        if (contexte.motif.test(texte)) return contexte;
    }

    const codePostal = texte.match(/\b(\d{5})\b/);
    if (codePostal) {
        return { ville: '', departement: codePostal[1].slice(0, 2) };
    }

    return null;
}

function contientContexteExplicite(lieu: string): boolean {
    return detecterContexteGeographique(lieu) !== null || /\bFrance\b/i.test(lieu);
}

async function geocoderLieu(lieu: string, contexte?: { ville: string; departement: string } | null): Promise<Coordonnees | null> {
    const requeteBase = nettoyerRequeteLieu(lieu);
    if (!requeteBase) return null;

    // Le Campus de Tohannic est un lieu connu et stable : on évite ici
    // les résultats ambigus du géocodeur (ex. « Giratoire de l'Université »).
    // Coordonnées GPS publiées par l'Université Bretagne Sud pour le campus.
    const libelleNormalise = requeteBase
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
    const estCampusTohannic = /\bcampus\s+de\s+tohannic\b|\bcampus\s+tohannic\b|\bubs\b.*\btohannic\b|\buniversite bretagne sud\b.*\btohannic\b/.test(libelleNormalise);

    if (estCampusTohannic) {
        return {
            lat: 47.645368,
            lon: -2.7522048,
            libelle: 'Campus de Tohannic, rue André Lwoff, 56000 Vannes',
        };
    }

    // N'ajoute une ville que si le lieu recherché est générique et que l'autre
    // extrémité du trajet permet d'identifier sans ambiguïté le secteur.
    const estAliasCampusVannes = /\b(ubs|universite bretagne sud|campus tohannic|ensibs)\b/i.test(requeteBase);
    const ajouterContexte = Boolean(
        contexte && (!contientContexteExplicite(requeteBase) || estAliasCampusVannes)
    );
    const requete = ajouterContexte && contexte?.ville
        ? `${requeteBase}, ${contexte.ville}, France`
        : requeteBase;

    let features: GeoplateformeFeature[] = [];

    for (const index of ['address', 'poi']) {
        const params = new URLSearchParams({ q: requete, index, limit: '5' });
        // depcode est un filtre officiel du géocodeur IGN pour les index
        // adresse et points d'intérêt. Il bloque notamment les homonymes DOM.
        if (ajouterContexte && contexte?.departement) {
            params.set('depcode', contexte.departement);
        }

        let response: Response;
        try {
            response = await fetchAvecTimeout(`${GEOCODAGE_URL}?${params.toString()}`);
        } catch (error: any) {
            throw new Error(`Impossible de contacter le service de géocodage pour « ${lieu} ». ${error?.message || ''}`.trim());
        }

        if (!response.ok) {
            throw new Error(`Le service de géocodage a répondu avec une erreur (${response.status}).`);
        }

        const data = await response.json();
        features = Array.isArray(data?.features) ? data.features : [];
        if (features.length > 0) break;
    }

    if (features.length === 0) return null;

    const candidatsValides = features
        .map((feature) => {
            const coords = feature?.geometry?.coordinates;
            const lon = Number(coords?.[0]);
            const lat = Number(coords?.[1]);
            const score = Number(feature?.properties?.score ?? 0);

            if (
                !Array.isArray(coords) ||
                !Number.isFinite(lon) || !Number.isFinite(lat) ||
                lon < -180 || lon > 180 || lat < -90 || lat > 90
            ) return null;

            return {
                lon, lat, score,
                libelle: feature?.properties?.label || feature?.properties?.name || '',
            };
        })
        .filter((item): item is { lon: number; lat: number; score: number; libelle: string } => item !== null)
        .sort((a, b) => b.score - a.score);

    if (candidatsValides.length === 0) return null;

    const meilleur = candidatsValides[0];
    if (meilleur.score > 0 && meilleur.score < SCORE_GEOCODAGE_MINIMUM) {
        throw new Error(
            `Le lieu « ${lieu} » n'a pas été retrouvé avec suffisamment de précision` +
            (meilleur.libelle ? ` (résultat proposé : ${meilleur.libelle}).` : '.') +
            ' Ajoute la ville ou le code postal pour éviter toute confusion.'
        );
    }

    return { lat: meilleur.lat, lon: meilleur.lon, libelle: meilleur.libelle };
}

async function calculerDistanceReelleKm(lieuDepart?: string, lieuArrivee?: string): Promise<number> {
    const dep = lieuDepart?.trim();
    const arr = lieuArrivee?.trim();

    if (!dep || !arr) {
        throw new Error('Lieu de départ ou d’arrivée manquant pour le calcul de distance.');
    }

    // On déduit le secteur depuis l'extrémité la plus explicite du trajet,
    // puis on l'applique uniquement à l'autre lieu s'il est générique.
    const contexteDepart = detecterContexteGeographique(dep);
    const contexteArrivee = detecterContexteGeographique(arr);
    const contexteCommun = contexteDepart || contexteArrivee;

    const [origine, destination] = await Promise.all([
        geocoderLieu(dep, contexteDepart || contexteArrivee || contexteCommun),
        geocoderLieu(arr, contexteArrivee || contexteDepart || contexteCommun),
    ]);

    if (!origine) {
        throw new Error(`Adresse de départ introuvable : « ${dep} ». Ajoute la commune ou le code postal.`);
    }
    if (!destination) {
        throw new Error(`Adresse d’arrivée introuvable : « ${arr} ». Ajoute la commune ou le code postal.`);
    }

    // OSRM attend l'ordre longitude,latitude (et non latitude,longitude).
    const coordonneesRoute = `${origine.lon},${origine.lat};${destination.lon},${destination.lat}`;
    const urlRoute = `${OSRM_URL}/${coordonneesRoute}?overview=false&alternatives=false&steps=false`;

    let responseRoute: Response;
    try {
        responseRoute = await fetchAvecTimeout(urlRoute);
    } catch (error: any) {
        throw new Error(`Impossible de calculer l'itinéraire routier. ${error?.message || ''}`.trim());
    }

    if (!responseRoute.ok) {
        throw new Error(`Le service d'itinéraire a répondu avec une erreur (${responseRoute.status}).`);
    }

    const dataRoute = await responseRoute.json();
    if (dataRoute?.code !== 'Ok' || !Array.isArray(dataRoute?.routes) || dataRoute.routes.length === 0) {
        throw new Error('Aucun itinéraire routier trouvé entre ces deux adresses. Vérifie les lieux renseignés.');
    }

    const distanceMetres = Number(dataRoute.routes[0]?.distance);
    if (!Number.isFinite(distanceMetres) || distanceMetres < 0) {
        throw new Error('Le service d’itinéraire a renvoyé une distance invalide.');
    }

    return Number((distanceMetres / 1000).toFixed(1));
}

function extraireComposantesDateHeure(rawDate: string): {
    year: number;
    month: number;
    day: number;
    hour: string;
    minute: string;
} | null {
    if (!rawDate) return null;

    const trimmed = rawDate.trim();
    const match = trimmed.match(
        /^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/
    );

    if (match) {
        return {
            year: Number(match[1]),
            month: Number(match[2]),
            day: Number(match[3]),
            hour: match[4] ?? '00',
            minute: match[5] ?? '00',
        };
    }

    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
        const useUtc = trimmed.endsWith('Z') || trimmed.endsWith('+00:00');
        return {
            year: useUtc ? parsed.getUTCFullYear() : parsed.getFullYear(),
            month: (useUtc ? parsed.getUTCMonth() : parsed.getMonth()) + 1,
            day: useUtc ? parsed.getUTCDate() : parsed.getDate(),
            hour: String(useUtc ? parsed.getUTCHours() : parsed.getHours()).padStart(2, '0'),
            minute: String(useUtc ? parsed.getUTCMinutes() : parsed.getMinutes()).padStart(2, '0'),
        };
    }

    return null;
}

function formaterHeureDepart(rawDate: string): string {
    const parts = extraireComposantesDateHeure(rawDate);
    if (parts) {
        return `${parts.hour}:${parts.minute}`;
    }

    const timeMatch = rawDate?.match(/(\d{2}:\d{2})/);
    return timeMatch ? timeMatch[1] : '--:--';
}

function formaterDateDepart(rawDate: string): string {
    const parts = extraireComposantesDateHeure(rawDate);
    if (!parts) return '--/--';

    const dateUtcMidi = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12, 0, 0));
    return dateUtcMidi.toLocaleDateString('fr-FR', {
        timeZone: 'UTC',
        weekday: 'short',
        day: '2-digit',
        month: '2-digit',
    });
}

function comparerReservationsParDateHeure(a: any, b: any): number {
    const pa = extraireComposantesDateHeure(getRawDateHeureReservation(a));
    const pb = extraireComposantesDateHeure(getRawDateHeureReservation(b));

    if (!pa && !pb) return 0;
    if (!pa) return 1;
    if (!pb) return -1;

    const cleA = `${String(pa.year).padStart(4, '0')}-${String(pa.month).padStart(2, '0')}-${String(pa.day).padStart(2, '0')} ${pa.hour}:${pa.minute}`;
    const cleB = `${String(pb.year).padStart(4, '0')}-${String(pb.month).padStart(2, '0')}-${String(pb.day).padStart(2, '0')} ${pb.hour}:${pb.minute}`;

    return cleA.localeCompare(cleB);
}

export function MesReservationsSection() {
    const { user } = useAuth();
    const [reservations, setReservations] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [validatingId, setValidatingId] = useState<number | null>(null);
    const [deletingId, setDeletingId] = useState<number | null>(null);

    const userId = user?.id_utilisateur ?? (user as any)?.id;
    const listeReservations = Array.isArray(reservations) ? reservations : [];

    const reservationsTriees = useMemo(() => {
        return [...listeReservations].sort(comparerReservationsParDateHeure);
    }, [listeReservations]);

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
            console.error('Erreur validation trajet :', e);
            Alert.alert(
                'Calcul ou validation impossible',
                e?.response?.data?.error ||
                e?.response?.data?.message ||
                e?.message ||
                'Trajet déjà comptabilisé ou erreur serveur.'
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
                                e?.response?.data?.message ||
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

            {loading && reservationsTriees.length === 0 ? (
                <View className="bg-white border border-[#E2E8F0] rounded-2xl p-4 items-center">
                    <ActivityIndicator color="#15803D" />
                </View>
            ) : reservationsTriees.length === 0 ? (
                <View className="bg-white border border-[#E2E8F0] rounded-2xl p-4">
                    <Text className="text-xs text-[#64748B]">
                        Aucune réservation trouvée pour ce compte.
                    </Text>
                </View>
            ) : (
                reservationsTriees.map((resa, index) => {
                    const resaId = getReservationId(resa);
                    const dejaEffectuee = estEffectuee(resa?.statut);
                    const estEnCoursValidation = resaId !== null && validatingId === resaId;
                    const estEnCoursSuppression = resaId !== null && deletingId === resaId;
                    const actionEnCours = estEnCoursValidation || estEnCoursSuppression;
                    const rawDateHeure = getRawDateHeureReservation(resa);
                    const heure = formaterHeureDepart(rawDateHeure);
                    const dateLibelle = formaterDateDepart(rawDateHeure);

                    return (
                        <View
                            key={resaId != null ? String(resaId) : `reservation-${index}`}
                            className="bg-white border border-[#E2E8F0] rounded-2xl p-4 mb-3"
                        >
                            <View className="flex-row items-center justify-between mb-2">
                                <Text className="text-[15px] font-bold text-[#0F172A] flex-1 pr-2">
                                    {resa.lieu_depart} {'>'} {resa.lieu_arrivee}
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
                            <View className="flex-row items-center justify-between">
                                <Text className="text-[13px] text-[#64748B]">
                                    {dateLibelle} à {heure}
                                </Text>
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