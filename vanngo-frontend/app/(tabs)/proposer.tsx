import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    ScrollView,
    Alert,
    KeyboardAvoidingView,
    Platform,
    Modal,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
    MapPin,
    Clock,
    Users,
    Car,
    PlusCircle,
} from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { offresService, vehiculesService } from '../../services/api';
import { Logo } from '../../components/Logo';
import { Vehicule } from '../../types';

type LieuFrequentConfig = {
    displayLabel: string;
    apiQuery: string;
    fallbackCoords: {
        longitude: number;
        latitude: number;
    };
};

const LIEUX_FREQUENTS: LieuFrequentConfig[] = [
    {
        displayLabel: 'UBS - Campus Tohannic',
        apiQuery: 'Université de Bretagne Sud Tohannic Vannes',
        fallbackCoords: { longitude: -2.7478, latitude: 47.6458 },
    },
    {
        displayLabel: 'ENSIBS - Vannes',
        apiQuery: 'ENSIBS Vannes',
        fallbackCoords: { longitude: -2.7455, latitude: 47.6462 },
    },
    {
        displayLabel: 'Gare SNCF Vannes',
        apiQuery: 'Gare de Vannes',
        fallbackCoords: { longitude: -2.7524, latitude: 47.6652 },
    },
    {
        displayLabel: 'Kercado',
        apiQuery: 'Kercado Vannes',
        fallbackCoords: { longitude: -2.7785, latitude: 47.6535 },
    },
    {
        displayLabel: 'P+R Ouest',
        apiQuery: 'Park and Ride Ouest Vannes',
        fallbackCoords: { longitude: -2.7850, latitude: 47.6665 },
    },
];

type LieuSelectionne = {
    label: string;
    longitude: number;
    latitude: number;
    kind?: string;
};

function extraireSuggestions(data: any): LieuSelectionne[] {
    const items = Array.isArray(data)
        ? data
        : Array.isArray(data?.results)
            ? data.results
            : Array.isArray(data?.features)
                ? data.features
                : [];

    return items
        .map((item: any) => {
            const props = item?.properties ?? item;
            const coords = item?.geometry?.coordinates;
            const longitude = Number(props?.x ?? props?.longitude ?? coords?.[0]);
            const latitude = Number(props?.y ?? props?.latitude ?? coords?.[1]);
            const label = String(
                props?.fulltext ?? props?.label ?? props?.name ?? props?.text ?? ''
            ).trim();

            if (!label || !Number.isFinite(longitude) || !Number.isFinite(latitude)) {
                return null;
            }
            if (longitude < -180 || longitude > 180 || latitude < -90 || latitude > 90) {
                return null;
            }

            return {
                label,
                longitude,
                latitude,
                kind: props?.kind ?? props?.type,
            } as LieuSelectionne;
        })
        .filter((item: LieuSelectionne | null): item is LieuSelectionne => item !== null);
}

async function rechercherLieux(texte: string): Promise<LieuSelectionne[]> {
    const params = new URLSearchParams({
        text: texte,
        type: 'PositionOfInterest,StreetAddress',
        maximumResponses: '6',
        terr: 'METROPOLE',
    });
    const response = await fetch(
        `https://data.geopf.fr/geocodage/completion/?${params.toString()}`
    );
    if (!response.ok) {
        throw new Error(`Erreur du service d'adresses (${response.status})`);
    }
    const data = await response.json();
    return extraireSuggestions(data);
}

function getVehiculeId(v: any): number | null {
    const raw = v?.id_vehicules ?? v?.id ?? v?.vehicule_id;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : null;
}

function pad2(n: number): string {
    return String(n).padStart(2, '0');
}

// Convertit un objet Date en "JJ/MM/AAAA" en fuseau local
function formatDateToFR(dateInput: Date): string {
    return `${pad2(dateInput.getDate())}/${pad2(dateInput.getMonth() + 1)}/${dateInput.getFullYear()}`;
}

// Convertit un objet Date en "AAAA-MM-JJ" en fuseau local
function formatDateToISO(dateInput: Date): string {
    return `${dateInput.getFullYear()}-${pad2(dateInput.getMonth() + 1)}-${pad2(dateInput.getDate())}`;
}

// Convertit un objet Date en "HH:MM" en fuseau local
function formatTimeToHM(dateInput: Date): string {
    return `${pad2(dateInput.getHours())}:${pad2(dateInput.getMinutes())}`;
}

// Clé comparable à la minute près : "AAAA-MM-JJ HH:MM"
function toMinuteKeyFromDate(d: Date): string {
    return `${formatDateToISO(d)} ${formatTimeToHM(d)}`;
}

// Normalise une date/heure brute ("AAAA-MM-JJ HH:MM:SS" ou ISO) vers "AAAA-MM-JJ HH:MM"
function normaliserCleHoraireBrute(raw: any): string | null {
    if (!raw) return null;
    const str = String(raw).trim();
    const match = str.match(/^(\d{4}-\d{2}-\d{2})[T\s](\d{2}:\d{2})/);
    if (match) {
        return `${match[1]} ${match[2]}`;
    }
    const parsed = new Date(str);
    if (!Number.isNaN(parsed.getTime())) {
        return toMinuteKeyFromDate(parsed);
    }
    return null;
}

function getConducteurIdOffre(offre: any): number | null {
    const raw =
        offre?.conducteur_id ??
        offre?.id_conducteur ??
        offre?.utilisateur_id ??
        offre?.id_utilisateur ??
        offre?.conducteur?.id_utilisateur ??
        offre?.conducteur?.id;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : null;
}

// Parse une chaîne "JJ/MM/AAAA" vers un Date local (sans décalage UTC)
function parseDateFRToLocalDate(dateFr: string, baseTime?: Date): Date | null {
    const match = dateFr.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!match) return null;
    const jour = Number(match[1]);
    const mois = Number(match[2]) - 1;
    const annee = Number(match[3]);
    const d = new Date(
        annee,
        mois,
        jour,
        baseTime ? baseTime.getHours() : 8,
        baseTime ? baseTime.getMinutes() : 0,
        0,
        0
    );
    if (
        d.getFullYear() !== annee ||
        d.getMonth() !== mois ||
        d.getDate() !== jour
    ) {
        return null;
    }
    return d;
}

// Parse une chaîne "HH:MM" (ou "HH:MM:SS") vers { hours, minutes }
function parseTimeHM(timeStr: string): { hours: number; minutes: number } | null {
    const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (!match) return null;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
    return { hours, minutes };
}

// Formate automatiquement la saisie au format JJ/MM/AAAA (pour le fallback web)
function formaterSaisieDateFR(text: string): string {
    const digits = text.replace(/\D/g, '').slice(0, 8);
    if (digits.length > 4) {
        return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
    }
    if (digits.length > 2) {
        return `${digits.slice(0, 2)}/${digits.slice(2)}`;
    }
    return digits;
}

function getDebutJournee(): Date {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
}

function getHeureParDefaut(): Date {
    const d = new Date();
    d.setHours(8, 0, 0, 0);
    return d;
}

export default function ProposerScreen() {
    const { user } = useAuth();
    const router = useRouter();

    const [vehicules, setVehicules] = useState<Vehicule[]>([]);
    const [selectedVehiculeId, setSelectedVehiculeId] = useState<number | null>(null);
    const [depart, setDepart] = useState('');
    const [arrivee, setArrivee] = useState('UBS - Campus Tohannic');

    const [departSelectionne, setDepartSelectionne] = useState<LieuSelectionne | null>(null);
    const [arriveeSelectionnee, setArriveeSelectionnee] = useState<LieuSelectionne | null>(null);
    const [suggestionsDepart, setSuggestionsDepart] = useState<LieuSelectionne[]>([]);
    const [suggestionsArrivee, setSuggestionsArrivee] = useState<LieuSelectionne[]>([]);
    const [chargementDepart, setChargementDepart] = useState(false);
    const [chargementArrivee, setChargementArrivee] = useState(false);
    const [erreurAdresses, setErreurAdresses] = useState('');

    const [dateObj, setDateObj] = useState<Date>(() => new Date());
    const [dateTrajet, setDateTrajet] = useState<string>(() => formatDateToFR(new Date()));

    const [timeObj, setTimeObj] = useState<Date>(() => getHeureParDefaut());
    const [heureTrajet, setHeureTrajet] = useState<string>(() => formatTimeToHM(getHeureParDefaut()));

    const [places, setPlaces] = useState(3);
    const [isPublishing, setIsPublishing] = useState(false);

    const [showDatePicker, setShowDatePicker] = useState(false);
    const [showTimePicker, setShowTimePicker] = useState(false);

    const onChangeDatePicker = (_event: any, selectedDate?: Date) => {
        if (Platform.OS === 'android') {
            setShowDatePicker(false);
        }
        if (selectedDate) {
            const nextDate = new Date(
                selectedDate.getFullYear(),
                selectedDate.getMonth(),
                selectedDate.getDate(),
                timeObj.getHours(),
                timeObj.getMinutes(),
                0,
                0
            );
            setDateObj(nextDate);
            setDateTrajet(formatDateToFR(nextDate));
        }
    };

    const onChangeTimePicker = (_event: any, selectedTime?: Date) => {
        if (Platform.OS === 'android') {
            setShowTimePicker(false);
        }
        if (selectedTime) {
            const nextTime = new Date(
                dateObj.getFullYear(),
                dateObj.getMonth(),
                dateObj.getDate(),
                selectedTime.getHours(),
                selectedTime.getMinutes(),
                0,
                0
            );
            setTimeObj(nextTime);
            setDateObj(nextTime);
            setHeureTrajet(formatTimeToHM(nextTime));
        }
    };

    const userId = user?.id_utilisateur ?? (user as any)?.id;

    const chargerVehicules = useCallback(async () => {
        if (!userId) return;
        try {
            const res = await vehiculesService.getByUser(userId);
            const liste: Vehicule[] = Array.isArray(res?.data)
                ? res.data
                : Array.isArray(res?.data?.data)
                    ? res.data.data
                    : [];
            setVehicules(liste);

            if (liste.length > 0) {
                setSelectedVehiculeId((prev) => {
                    const prevExists = liste.some((item) => getVehiculeId(item) === prev);
                    return prevExists ? prev : getVehiculeId(liste[0]);
                });
            } else {
                setSelectedVehiculeId(null);
            }
        } catch (error) {
            console.error('Erreur chargement véhicules :', error);
        }
    }, [userId]);

    useEffect(() => {
        chargerVehicules();
    }, [chargerVehicules]);

    // Résout un raccourci fréquent via l'API Géoplateforme tout en conservant le libellé affiché
    const selectionnerLieuFrequent = useCallback(
        async (lieu: LieuFrequentConfig, cible: 'depart' | 'arrivee') => {
            setErreurAdresses('');
            if (cible === 'depart') {
                setDepart(lieu.displayLabel);
                setDepartSelectionne(null);
                setSuggestionsDepart([]);
                setChargementDepart(true);
            } else {
                setArrivee(lieu.displayLabel);
                setArriveeSelectionnee(null);
                setSuggestionsArrivee([]);
                setChargementArrivee(true);
            }

            try {
                const resultats = await rechercherLieux(lieu.apiQuery);
                const premier = resultats[0];
                const selection: LieuSelectionne = premier
                    ? { ...premier, label: lieu.displayLabel }
                    : {
                        label: lieu.displayLabel,
                        longitude: lieu.fallbackCoords.longitude,
                        latitude: lieu.fallbackCoords.latitude,
                    };

                if (cible === 'depart') {
                    setDepartSelectionne(selection);
                } else {
                    setArriveeSelectionnee(selection);
                }
            } catch {
                const fallback: LieuSelectionne = {
                    label: lieu.displayLabel,
                    longitude: lieu.fallbackCoords.longitude,
                    latitude: lieu.fallbackCoords.latitude,
                };
                if (cible === 'depart') {
                    setDepartSelectionne(fallback);
                } else {
                    setArriveeSelectionnee(fallback);
                }
            } finally {
                if (cible === 'depart') {
                    setChargementDepart(false);
                } else {
                    setChargementArrivee(false);
                }
            }
        },
        []
    );

    // Initialise la destination par défaut ("UBS - Campus Tohannic") au chargement
    useEffect(() => {
        const destinationDefaut = LIEUX_FREQUENTS[0];
        if (destinationDefaut) {
            selectionnerLieuFrequent(destinationDefaut, 'arrivee');
        }
    }, [selectionnerLieuFrequent]);

    // Autocomplétion du départ : aucune adresse n'est géocodée automatiquement.
    useEffect(() => {
        const texte = depart.trim();
        const estLieuFrequent = LIEUX_FREQUENTS.some((l) => l.displayLabel === texte);
        if (departSelectionne?.label === texte || estLieuFrequent || texte.length < 3) {
            setSuggestionsDepart([]);
            setChargementDepart(false);
            return;
        }

        let actif = true;
        const timer = setTimeout(async () => {
            try {
                setChargementDepart(true);
                setErreurAdresses('');
                const resultats = await rechercherLieux(texte);
                if (actif) setSuggestionsDepart(resultats);
            } catch (error) {
                if (actif) {
                    setSuggestionsDepart([]);
                    setErreurAdresses("Impossible de charger les suggestions d'adresses. Réessaie.");
                    console.warn('Autocomplétion départ :', error);
                }
            } finally {
                if (actif) setChargementDepart(false);
            }
        }, 350);

        return () => {
            actif = false;
            clearTimeout(timer);
        };
    }, [depart, departSelectionne]);

    // Autocomplétion de l'arrivée.
    useEffect(() => {
        const texte = arrivee.trim();
        const estLieuFrequent = LIEUX_FREQUENTS.some((l) => l.displayLabel === texte);
        if (arriveeSelectionnee?.label === texte || estLieuFrequent || texte.length < 3) {
            setSuggestionsArrivee([]);
            setChargementArrivee(false);
            return;
        }

        let actif = true;
        const timer = setTimeout(async () => {
            try {
                setChargementArrivee(true);
                setErreurAdresses('');
                const resultats = await rechercherLieux(texte);
                if (actif) setSuggestionsArrivee(resultats);
            } catch (error) {
                if (actif) {
                    setSuggestionsArrivee([]);
                    setErreurAdresses("Impossible de charger les suggestions d'adresses. Réessaie.");
                    console.warn('Autocomplétion arrivée :', error);
                }
            } finally {
                if (actif) setChargementArrivee(false);
            }
        }, 350);

        return () => {
            actif = false;
            clearTimeout(timer);
        };
    }, [arrivee, arriveeSelectionnee]);

    const listeVehicules = Array.isArray(vehicules) ? vehicules : [];

    const handlePublier = async () => {
        if (!user || isPublishing) return;
        if (!depart.trim() || !arrivee.trim()) {
            Alert.alert('Champs requis', 'Renseigne le lieu de départ et la destination.');
            return;
        }
        if (!departSelectionne || departSelectionne.label !== depart.trim()) {
            Alert.alert(
                'Départ à sélectionner',
                'Choisis une adresse dans les suggestions pour confirmer le lieu de départ.'
            );
            return;
        }
        if (!arriveeSelectionnee || arriveeSelectionnee.label !== arrivee.trim()) {
            Alert.alert(
                'Destination à sélectionner',
                'Choisis une adresse dans les suggestions pour confirmer la destination.'
            );
            return;
        }
        if (listeVehicules.length === 0 || selectedVehiculeId === null) {
            Alert.alert('Véhicule requis', 'Ajoute ou sélectionne un véhicule pour ce trajet.');
            return;
        }

        const parsedDate = parseDateFRToLocalDate(dateTrajet, timeObj);
        if (!parsedDate) {
            Alert.alert('Date invalide', 'Saisis ou sélectionne une date valide au format JJ/MM/AAAA.');
            return;
        }

        const parsedTime = parseTimeHM(heureTrajet);
        if (!parsedTime) {
            Alert.alert('Heure invalide', 'Saisis ou sélectionne une heure valide au format HH:MM.');
            return;
        }

        const dateLocaleFinale = new Date(
            parsedDate.getFullYear(),
            parsedDate.getMonth(),
            parsedDate.getDate(),
            parsedTime.hours,
            parsedTime.minutes,
            0,
            0
        );

        // Autorise l'heure exacte courante (ex: 15h00 si on est à 15h00), refuse uniquement les minutes passées
        const cleCible = toMinuteKeyFromDate(dateLocaleFinale);
        const cleMaintenant = toMinuteKeyFromDate(new Date());
        if (cleCible < cleMaintenant) {
            Alert.alert(
                'Horaire passé',
                'Choisis une date et une heure qui ne sont pas déjà passées.'
            );
            return;
        }

        const dateIso = formatDateToISO(dateLocaleFinale);
        const heureSql = `${pad2(dateLocaleFinale.getHours())}:${pad2(dateLocaleFinale.getMinutes())}:00`;
        const dateHeureSql = `${dateIso} ${heureSql}`;

        setIsPublishing(true);
        try {
            // Vérifie qu'une offre n'existe pas déjà pour ce conducteur sur le même créneau horaire
            const resOffres = await offresService.getAll();
            const toutesOffres: any[] = Array.isArray(resOffres?.data)
                ? resOffres.data
                : Array.isArray(resOffres?.data?.data)
                    ? resOffres.data.data
                    : [];

            const numUserId = Number(userId);
            const doublonHoraire = toutesOffres.some((offre) => {
                const condId = getConducteurIdOffre(offre);
                if (!Number.isFinite(numUserId) || condId !== numUserId) return false;
                const rawDateOffre =
                    offre?.date_heure_depart ??
                    offre?.date_depart ??
                    offre?.date_heure ??
                    offre?.date;
                return normaliserCleHoraireBrute(rawDateOffre) === cleCible;
            });

            if (doublonHoraire) {
                Alert.alert(
                    'Horaire déjà proposé',
                    'Tu as déjà publié une offre sur cet horaire. Choisis un autre créneau.'
                );
                return;
            }

            await offresService.publier({
                conducteur_id: userId,
                vehicules_id_vehicules: selectedVehiculeId,
                lieu_depart: departSelectionne.label,
                lieu_arrivee: arriveeSelectionnee.label,
                date_heure_depart: dateHeureSql,
                place_disponible: places,
            });

            Alert.alert('Offre publiée !', 'Ton trajet est maintenant visible par la communauté UBS.');
            setDepart('');
            setDepartSelectionne(null);
            setSuggestionsDepart([]);
            router.push('/(tabs)');
        } catch (e: any) {
            console.error('Erreur publication offre :', e?.response?.data || e);
            Alert.alert(
                'Erreur',
                e?.response?.data?.message ||
                e?.response?.data?.error ||
                'Impossible de publier le trajet. Vérifie que tu as enregistré un véhicule dans ton profil.'
            );
        } finally {
            setIsPublishing(false);
        }
    };

    return (
        <SafeAreaView className="flex-1 bg-[#F8FAFC]" edges={['top']}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                className="flex-1"
            >
                <ScrollView
                    contentContainerStyle={{ padding: 20, paddingBottom: 110 }}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    {/* En-tête avec Logotype */}
                    <View className="mb-5">
                        <Logo variant="light" size="sm" />
                    </View>

                    <Text className="text-[11px] font-bold uppercase tracking-wider text-[#15803D] mb-1">
                        PARTAGER UN TRAJET
                    </Text>
                    <Text className="text-[24px] font-extrabold text-[#0F172A] mb-5">
                        Proposer un covoiturage
                    </Text>

                    {/* Sélection du véhicule */}
                    <Text className="text-xs font-bold text-[#0F172A] mb-2">
                        Véhicule utilisé ({listeVehicules.length})
                    </Text>
                    {listeVehicules.length === 0 ? (
                        <TouchableOpacity
                            onPress={() => router.push('/(tabs)/profil')}
                            className="bg-[#DCFCE7] border border-[#15803D] rounded-2xl p-4 mb-5 flex-row items-center justify-between"
                        >
                            <View className="flex-1 pr-3">
                                <Text className="text-[#15803D] font-bold text-sm">
                                    Aucun véhicule enregistré
                                </Text>
                                <Text className="text-[#0F172A] text-xs mt-0.5">
                                    Ajoute ta voiture dans ton profil pour calculer les économies de CO₂.
                                </Text>
                            </View>
                            <Text className="text-[#15803D] font-extrabold text-xs">
                                Ajouter →
                            </Text>
                        </TouchableOpacity>
                    ) : (
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            className="mb-5"
                        >
                            {listeVehicules.map((v, index) => {
                                const vId = getVehiculeId(v);
                                const isSelected = vId !== null && selectedVehiculeId === vId;
                                return (
                                    <TouchableOpacity
                                        key={vId != null ? String(vId) : `vehicule-${index}`}
                                        onPress={() => setSelectedVehiculeId(vId)}
                                        className={`mr-3 px-4 py-3 rounded-2xl border flex-row items-center gap-2.5 ${isSelected
                                            ? 'bg-[#DCFCE7] border-[#15803D]'
                                            : 'bg-white border-[#E2E8F0]'
                                            }`}
                                    >
                                        <Car
                                            color={isSelected ? '#15803D' : '#64748B'}
                                            size={18}
                                            strokeWidth={2}
                                        />
                                        <View>
                                            <Text
                                                className={`font-bold text-sm ${isSelected ? 'text-[#15803D]' : 'text-[#0F172A]'
                                                    }`}
                                            >
                                                {(v.marque || '').toUpperCase()} {(v.modele || '').toUpperCase()}
                                            </Text>
                                            <Text className="text-[11px] text-[#64748B] capitalize">
                                                {v.motorisation}
                                            </Text>
                                        </View>
                                    </TouchableOpacity>
                                );
                            })}
                        </ScrollView>
                    )}

                    {/* Formulaire Itinéraire & Horaire */}
                    <View className="bg-white border border-[#E2E8F0] rounded-2xl p-5 mb-5">
                        {/* Départ */}
                        <Text className="text-xs font-bold text-[#0F172A] mb-1.5">
                            Point de départ
                        </Text>
                        <View className="flex-row items-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3.5 py-3 mb-2 gap-2.5">
                            <MapPin color="#15803D" size={18} strokeWidth={2} />
                            <TextInput
                                placeholder="Ex : Kercado, Gare Vannes, Auray..."
                                placeholderTextColor="#94A3B8"
                                value={depart}
                                onChangeText={(text) => {
                                    setDepart(text);
                                    setDepartSelectionne(null);
                                    setSuggestionsDepart([]);
                                }}
                                className="flex-1 text-[15px] text-[#0F172A] p-0"
                            />
                        </View>

                        {(chargementDepart || suggestionsDepart.length > 0) && (
                            <View className="mb-3 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
                                {chargementDepart && (
                                    <Text className="px-3 py-2 text-xs text-[#64748B]">
                                        Recherche des lieux...
                                    </Text>
                                )}
                                {suggestionsDepart.map((suggestion, index) => (
                                    <TouchableOpacity
                                        key={`depart-${index}-${suggestion.longitude}-${suggestion.latitude}`}
                                        onPress={() => {
                                            setDepart(suggestion.label);
                                            setDepartSelectionne(suggestion);
                                            setSuggestionsDepart([]);
                                        }}
                                        className="flex-row items-center px-3 py-3 border-t border-[#F1F5F9]"
                                    >
                                        <MapPin color="#15803D" size={17} />
                                        <View className="flex-1 ml-2">
                                            <Text className="text-sm font-semibold text-[#0F172A]">
                                                {suggestion.label}
                                            </Text>
                                            {!!suggestion.kind && (
                                                <Text className="text-[10px] text-[#64748B]">
                                                    {suggestion.kind}
                                                </Text>
                                            )}
                                        </View>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        )}
                        {departSelectionne && (
                            <Text className="text-[11px] text-[#15803D] mb-3">
                                ✓ Lieu de départ confirmé
                            </Text>
                        )}

                        {/* Raccourcis rapides */}
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            className="mb-4"
                        >
                            {LIEUX_FREQUENTS.map((lieu) => (
                                <TouchableOpacity
                                    key={lieu.displayLabel}
                                    onPress={() => selectionnerLieuFrequent(lieu, 'depart')}
                                    className="mr-2 bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-1 rounded-lg"
                                >
                                    <Text className="text-[11px] font-medium text-[#64748B]">
                                        {lieu.displayLabel}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </ScrollView>

                        {/* Destination */}
                        <Text className="text-xs font-bold text-[#0F172A] mb-1.5">
                            Destination
                        </Text>
                        <View className="flex-row items-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3.5 py-3 mb-4 gap-2.5">
                            <MapPin color="#0F172A" size={18} strokeWidth={2} />
                            <TextInput
                                placeholder="UBS - Campus Tohannic"
                                placeholderTextColor="#94A3B8"
                                value={arrivee}
                                onChangeText={(text) => {
                                    setArrivee(text);
                                    setArriveeSelectionnee(null);
                                    setSuggestionsArrivee([]);
                                }}
                                className="flex-1 text-[15px] text-[#0F172A] p-0"
                            />
                        </View>

                        {(chargementArrivee || suggestionsArrivee.length > 0) && (
                            <View className="mb-3 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
                                {chargementArrivee && (
                                    <Text className="px-3 py-2 text-xs text-[#64748B]">
                                        Recherche des lieux...
                                    </Text>
                                )}
                                {suggestionsArrivee.map((suggestion, index) => (
                                    <TouchableOpacity
                                        key={`arrivee-${index}-${suggestion.longitude}-${suggestion.latitude}`}
                                        onPress={() => {
                                            setArrivee(suggestion.label);
                                            setArriveeSelectionnee(suggestion);
                                            setSuggestionsArrivee([]);
                                        }}
                                        className="flex-row items-center px-3 py-3 border-t border-[#F1F5F9]"
                                    >
                                        <MapPin color="#15803D" size={17} />
                                        <View className="flex-1 ml-2">
                                            <Text className="text-sm font-semibold text-[#0F172A]">
                                                {suggestion.label}
                                            </Text>
                                            {!!suggestion.kind && (
                                                <Text className="text-[10px] text-[#64748B]">
                                                    {suggestion.kind}
                                                </Text>
                                            )}
                                        </View>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        )}
                        {arriveeSelectionnee && (
                            <Text className="text-[11px] text-[#15803D] mb-3">
                                ✓ Destination confirmée
                            </Text>
                        )}
                        {!!erreurAdresses && (
                            <Text className="text-[11px] text-red-600 mb-3">
                                {erreurAdresses}
                            </Text>
                        )}

                        {/* Raccourcis rapides */}
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            className="mb-4"
                        >
                            {LIEUX_FREQUENTS.map((lieu) => (
                                <TouchableOpacity
                                    key={lieu.displayLabel}
                                    onPress={() => selectionnerLieuFrequent(lieu, 'arrivee')}
                                    className="mr-2 bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-1 rounded-lg"
                                >
                                    <Text className="text-[11px] font-medium text-[#64748B]">
                                        {lieu.displayLabel}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </ScrollView>

                        {/* Date et Heure */}
                        <View className="flex-row gap-3 mb-4">
                            {/* Date */}
                            <View className="flex-1 min-w-0">
                                <Text className="text-xs font-bold text-[#0F172A] mb-1.5">
                                    Date (JJ/MM/AAAA)
                                </Text>

                                {Platform.OS === 'web' ? (
                                    <TextInput
                                        value={dateTrajet}
                                        onChangeText={(text) => setDateTrajet(formaterSaisieDateFR(text))}
                                        placeholder="13/12/2026"
                                        placeholderTextColor="#94A3B8"
                                        maxLength={10}
                                        className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3.5 py-3 text-[15px] text-[#0F172A]"
                                    />
                                ) : (
                                    <>
                                        <TouchableOpacity
                                            onPress={() => setShowDatePicker(true)}
                                            activeOpacity={0.8}
                                            className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3.5 py-3 flex-row items-center justify-between"
                                        >
                                            <Text className="text-[15px] text-[#0F172A]">
                                                {dateTrajet || formatDateToFR(dateObj)}
                                            </Text>
                                            <Text className="text-xs font-bold text-[#15803D]">
                                                Date
                                            </Text>
                                        </TouchableOpacity>

                                        {Platform.OS === 'android' && showDatePicker && (
                                            <DateTimePicker
                                                value={dateObj}
                                                mode="date"
                                                display="default"
                                                locale="fr-FR"
                                                minimumDate={getDebutJournee()}
                                                onChange={onChangeDatePicker}
                                            />
                                        )}

                                        {Platform.OS === 'ios' && (
                                            <Modal
                                                visible={showDatePicker}
                                                transparent
                                                animationType="fade"
                                                onRequestClose={() => setShowDatePicker(false)}
                                            >
                                                <View className="flex-1 bg-black/45 justify-center px-5">
                                                    <View className="bg-white border border-[#E2E8F0] rounded-2xl p-4">
                                                        <Text className="text-sm font-extrabold text-[#0F172A] mb-2">
                                                            Choisir une date
                                                        </Text>

                                                        <DateTimePicker
                                                            value={dateObj}
                                                            mode="date"
                                                            display="spinner"
                                                            themeVariant="light"
                                                            textColor="#0F172A"
                                                            locale="fr-FR"
                                                            minimumDate={getDebutJournee()}
                                                            onChange={onChangeDatePicker}
                                                            style={{ backgroundColor: '#FFFFFF' }}
                                                        />

                                                        <TouchableOpacity
                                                            onPress={() => {
                                                                setDateTrajet(formatDateToFR(dateObj));
                                                                setShowDatePicker(false);
                                                            }}
                                                            className="mt-3 bg-[#15803D] py-3 rounded-xl items-center"
                                                        >
                                                            <Text className="text-white font-bold text-sm">
                                                                Valider la date
                                                            </Text>
                                                        </TouchableOpacity>
                                                    </View>
                                                </View>
                                            </Modal>
                                        )}
                                    </>
                                )}
                            </View>

                            {/* Heure */}
                            <View className="flex-1 min-w-0">
                                <Text className="text-xs font-bold text-[#0F172A] mb-1.5">
                                    Heure (HH:MM)
                                </Text>

                                {Platform.OS === 'web' ? (
                                    <View className="w-full flex-row items-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3.5 py-3 gap-2">
                                        <Clock color="#64748B" size={16} strokeWidth={2} />
                                        <TextInput
                                            value={heureTrajet}
                                            onChangeText={setHeureTrajet}
                                            placeholder="08:00"
                                            className="flex-1 text-[15px] text-[#0F172A] p-0"
                                        />
                                    </View>
                                ) : (
                                    <>
                                        <TouchableOpacity
                                            onPress={() => setShowTimePicker(true)}
                                            activeOpacity={0.8}
                                            className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3.5 py-3 flex-row items-center justify-between gap-2"
                                        >
                                            <View className="flex-row items-center gap-2">
                                                <Clock color="#64748B" size={16} strokeWidth={2} />
                                                <Text className="text-[15px] text-[#0F172A]">
                                                    {heureTrajet || formatTimeToHM(timeObj)}
                                                </Text>
                                            </View>
                                            <Text className="text-xs font-bold text-[#15803D]">
                                                Heure
                                            </Text>
                                        </TouchableOpacity>

                                        {Platform.OS === 'android' && showTimePicker && (
                                            <DateTimePicker
                                                value={timeObj}
                                                mode="time"
                                                is24Hour
                                                display="default"
                                                locale="fr-FR"
                                                onChange={onChangeTimePicker}
                                            />
                                        )}

                                        {Platform.OS === 'ios' && (
                                            <Modal
                                                visible={showTimePicker}
                                                transparent
                                                animationType="fade"
                                                onRequestClose={() => setShowTimePicker(false)}
                                            >
                                                <View className="flex-1 bg-black/45 justify-center px-5">
                                                    <View className="bg-white border border-[#E2E8F0] rounded-2xl p-4">
                                                        <Text className="text-sm font-extrabold text-[#0F172A] mb-2">
                                                            Choisir une heure
                                                        </Text>

                                                        <DateTimePicker
                                                            value={timeObj}
                                                            mode="time"
                                                            is24Hour
                                                            display="spinner"
                                                            themeVariant="light"
                                                            textColor="#0F172A"
                                                            locale="fr-FR"
                                                            onChange={onChangeTimePicker}
                                                            style={{ backgroundColor: '#FFFFFF' }}
                                                        />

                                                        <TouchableOpacity
                                                            onPress={() => {
                                                                setHeureTrajet(formatTimeToHM(timeObj));
                                                                setShowTimePicker(false);
                                                            }}
                                                            className="mt-3 bg-[#15803D] py-3 rounded-xl items-center"
                                                        >
                                                            <Text className="text-white font-bold text-sm">
                                                                Valider l'heure
                                                            </Text>
                                                        </TouchableOpacity>
                                                    </View>
                                                </View>
                                            </Modal>
                                        )}
                                    </>
                                )}
                            </View>
                        </View>

                        {/* Sélecteur de places disponibles (1 à 4) */}
                        <Text className="text-xs font-bold text-[#0F172A] mb-2">
                            Places disponibles
                        </Text>
                        <View className="flex-row gap-2.5">
                            {[1, 2, 3, 4].map((nb) => (
                                <TouchableOpacity
                                    key={nb}
                                    onPress={() => setPlaces(nb)}
                                    className={`flex-1 py-3 rounded-xl border items-center flex-row justify-center gap-1.5 ${places === nb
                                        ? 'bg-[#DCFCE7] border-[#15803D]'
                                        : 'bg-[#F8FAFC] border-[#E2E8F0]'
                                        }`}
                                >
                                    <Users
                                        color={places === nb ? '#15803D' : '#64748B'}
                                        size={15}
                                        strokeWidth={2}
                                    />
                                    <Text
                                        className={`font-extrabold text-sm ${places === nb ? 'text-[#15803D]' : 'text-[#0F172A]'
                                            }`}
                                    >
                                        {nb}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </View>

                    {/* Bouton de publication Bleu Nuit */}
                    <TouchableOpacity
                        onPress={handlePublier}
                        activeOpacity={0.85}
                        disabled={isPublishing}
                        className="bg-[#0F172A] py-4 rounded-xl flex-row items-center justify-center gap-2"
                    >
                        <PlusCircle color="#FFFFFF" size={18} strokeWidth={2.2} />
                        <Text className="text-white font-bold text-[15px]">
                            {isPublishing ? 'Publication...' : 'Publier le trajet'}
                        </Text>
                    </TouchableOpacity>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}
