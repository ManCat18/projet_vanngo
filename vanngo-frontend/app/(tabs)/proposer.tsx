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

// Convertit "JJ/MM/AAAA" -> "AAAA-MM-JJ" pour l'API / MySQL
function formatDateToISO(dateFr: string): string {
    const match = dateFr.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!match) return dateFr.trim();
    const [, jour, mois, annee] = match;
    return `${annee}-${mois}-${jour}`;
}

function formatDateToISODirect(d: Date): string {
    const annee = String(d.getFullYear());
    const mois = String(d.getMonth() + 1).padStart(2, '0');
    const jour = String(d.getDate()).padStart(2, '0');
    return `${annee}-${mois}-${jour}`;
}

// Convertit "AAAA-MM-JJ" (ou objet Date) -> "JJ/MM/AAAA" pour l'affichage à l'écran
function formatDateToFR(dateInput: string | Date): string {
    if (dateInput instanceof Date) {
        const jour = String(dateInput.getDate()).padStart(2, '0');
        const mois = String(dateInput.getMonth() + 1).padStart(2, '0');
        const annee = String(dateInput.getFullYear());
        return `${jour}/${mois}/${annee}`;
    }

    const clean = dateInput.trim();
    const isoMatch = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
        const [, annee, mois, jour] = isoMatch;
        return `${jour}/${mois}/${annee}`;
    }
    return clean;
}

// Formate automatiquement la saisie au format JJ/MM/AAAA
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

export default function ProposerScreen() {
    const { user } = useAuth();
    const router = useRouter();

    const [vehicules, setVehicules] = useState<Vehicule[]>([]);
    const [selectedVehiculeId, setSelectedVehiculeId] = useState<number | null>(null);
    const [depart, setDepart] = useState('');
    const [arrivee, setArrivee] = useState('UBS - Campus Tohannic');
    const [dateObj, setDateObj] = useState<Date>(() => new Date());
    const [dateTrajet, setDateTrajet] = useState<string>(() => formatDateToFR(new Date()));
    const [heureTrajet, setHeureTrajet] = useState('08:00');
    const [places, setPlaces] = useState(3);
    const [isPublishing, setIsPublishing] = useState(false);
    const [showDatePicker, setShowDatePicker] = useState(false);

    const onChangeDatePicker = (_event: any, selectedDate?: Date) => {
        if (Platform.OS === 'android') {
            setShowDatePicker(false);
        }
        if (selectedDate) {
            setDateObj(selectedDate);
            setDateTrajet(formatDateToFR(selectedDate));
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

        const dateIso = dateTrajet.trim() ? formatDateToISO(dateTrajet) : formatDateToISODirect(dateObj);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) {
            Alert.alert('Date invalide', 'Saisis une date valide au format JJ/MM/AAAA.');
            return;
        }

        const dateHeureSql = `${dateIso} ${heureTrajet.trim()}:00`;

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

                        {/* Date et Heure */}
                        <View className="flex-row gap-3 mb-4">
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
                                                Calendrier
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
                            <View className="flex-1 min-w-0">
                                <Text className="text-xs font-bold text-[#0F172A] mb-1.5">
                                    Heure (HH:MM)
                                </Text>
                                <View className="w-full flex-row items-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3.5 py-3 gap-2">
                                    <Clock color="#64748B" size={16} strokeWidth={2} />
                                    <TextInput
                                        value={heureTrajet}
                                        onChangeText={setHeureTrajet}
                                        placeholder="08:00"
                                        className="flex-1 text-[15px] text-[#0F172A] p-0"
                                    />
                                </View>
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