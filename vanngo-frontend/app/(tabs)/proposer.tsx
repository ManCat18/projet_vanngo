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

const LIEUX_FREQUENTS = [
    'UBS - Campus Tohannic',
    'ENSIBS - Vannes',
    'Gare SNCF Vannes',
    'Kercado',
    'P+R Ouest',
];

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

    const listeVehicules = Array.isArray(vehicules) ? vehicules : [];

    const handlePublier = async () => {
        if (!user || isPublishing) return;
        if (!depart.trim() || !arrivee.trim()) {
            Alert.alert('Champs requis', 'Renseigne le lieu de départ et la destination.');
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

        const dateIso = formatDateToISO(dateLocaleFinale);
        const heureSql = `${pad2(dateLocaleFinale.getHours())}:${pad2(dateLocaleFinale.getMinutes())}:00`;
        const dateHeureSql = `${dateIso} ${heureSql}`;

        setIsPublishing(true);
        try {
            await offresService.publier({
                conducteur_id: userId,
                vehicules_id_vehicules: selectedVehiculeId,
                lieu_depart: depart.trim(),
                lieu_arrivee: arrivee.trim(),
                date_heure_depart: dateHeureSql,
                place_disponible: places,
            });

            Alert.alert('Offre publiée !', 'Ton trajet est maintenant visible par la communauté UBS.');
            setDepart('');
            router.push('/(tabs)');
        } catch (e: any) {
            console.error('Erreur publication offre :', e?.response?.data || e);
            Alert.alert(
                'Erreur',
                e?.response?.data?.message ||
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
                                onChangeText={setDepart}
                                className="flex-1 text-[15px] text-[#0F172A] p-0"
                            />
                        </View>

                        {/* Raccourcis rapides */}
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            className="mb-4"
                        >
                            {LIEUX_FREQUENTS.map((lieu) => (
                                <TouchableOpacity
                                    key={lieu}
                                    onPress={() => setDepart(lieu)}
                                    className="mr-2 bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-1 rounded-lg"
                                >
                                    <Text className="text-[11px] font-medium text-[#64748B]">
                                        {lieu}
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
                                onChangeText={setArrivee}
                                className="flex-1 text-[15px] text-[#0F172A] p-0"
                            />
                        </View>

                        {/* Raccourcis rapides */}
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            className="mb-4"
                        >
                            {LIEUX_FREQUENTS.map((lieu) => (
                                <TouchableOpacity
                                    key={lieu}
                                    onPress={() => setArrivee(lieu)}
                                    className="mr-2 bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-1 rounded-lg"
                                >
                                    <Text className="text-[11px] font-medium text-[#64748B]">
                                        {lieu}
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