import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    ScrollView,
    Alert,
} from 'react-native';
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

// Convertit "JJ/MM/AAAA" -> "AAAA-MM-JJ" pour l'API / MySQL
function formatDateToISO(dateFr: string): string {
    const match = dateFr.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!match) return dateFr.trim();
    const [, jour, mois, annee] = match;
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

export default function ProposerScreen() {
    const { user } = useAuth();
    const router = useRouter();

    const [vehicules, setVehicules] = useState<Vehicule[]>([]);
    const [selectedVehiculeId, setSelectedVehiculeId] = useState<number | null>(null);
    const [depart, setDepart] = useState('');
    const [arrivee, setArrivee] = useState('UBS - Campus Tohannic');
    const [dateTrajet, setDateTrajet] = useState(() => formatDateToFR(new Date()));
    const [heureTrajet, setHeureTrajet] = useState('08:00');
    const [places, setPlaces] = useState(3);

    const chargerVehicules = useCallback(async () => {
        if (!user) return;
        try {
            const res = await vehiculesService.getByUser(user.id_utilisateur);
            const liste: Vehicule[] = res.data || [];
            setVehicules(liste);
            if (liste.length > 0) {
                setSelectedVehiculeId(liste[0].id_vehicules);
            }
        } catch (error) {
            console.error('Erreur chargement véhicules :', error);
        }
    }, [user]);

    useEffect(() => {
        chargerVehicules();
    }, [chargerVehicules]);

    const listeVehicules = Array.isArray(vehicules) ? vehicules : [];

    const handlePublier = async () => {
        if (!user) return;
        if (!depart.trim() || !arrivee.trim()) {
            Alert.alert('Champs requis', 'Renseigne le lieu de départ et la destination.');
            return;
        }
        if (!selectedVehiculeId && vehicules.length > 0) {
            Alert.alert('Véhicule requis', 'Sélectionne un véhicule pour ce trajet.');
            return;
        }

        const dateIso = formatDateToISO(dateTrajet);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) {
            Alert.alert('Date invalide', 'Saisis une date valide au format JJ/MM/AAAA.');
            return;
        }

        const dateHeureSql = `${dateIso} ${heureTrajet.trim()}:00`;

        try {
            await offresService.publier({
                conducteur_id: user.id_utilisateur,
                vehicules_id_vehicules: selectedVehiculeId || 1,
                lieu_depart: depart.trim(),
                lieu_arrivee: arrivee.trim(),
                date_heure_depart: dateHeureSql,
                place_disponible: places,
            });

            Alert.alert('Offre publiée !', 'Ton trajet est maintenant visible par la communauté UBS.');
            setDepart('');
            router.push('/(tabs)');
        } catch (e) {
            Alert.alert(
                'Erreur',
                'Impossible de publier le trajet. Vérifie que tu as enregistré un véhicule dans ton profil.'
            );
        }
    };

    return (
        <SafeAreaView className="flex-1 bg-[#F8FAFC]">
            <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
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
                    Véhicule utilisé
                </Text>
                {vehicules.length === 0 ? (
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
                            const isSelected = selectedVehiculeId === v.id_vehicules;
                            return (
                                <TouchableOpacity
                                    key={v?.id_vehicules != null ? String(v.id_vehicules) : `vehicule-${index}`}
                                    onPress={() => setSelectedVehiculeId(v.id_vehicules)}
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
                                            {v.marque} {v.modele}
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
                            <TextInput
                                value={dateTrajet}
                                onChangeText={(text) => setDateTrajet(formaterSaisieDateFR(text))}
                                placeholder="11/12/2026"
                                placeholderTextColor="#94A3B8"
                                keyboardType="numbers-and-punctuation"
                                maxLength={10}
                                className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3.5 py-3 text-[15px] text-[#0F172A]"
                            />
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
                    className="bg-[#0F172A] py-4 rounded-xl flex-row items-center justify-center gap-2"
                >
                    <PlusCircle color="#FFFFFF" size={18} strokeWidth={2.2} />
                    <Text className="text-white font-bold text-[15px]">
                        Publier le trajet
                    </Text>
                </TouchableOpacity>
            </ScrollView>
        </SafeAreaView>
    );
}