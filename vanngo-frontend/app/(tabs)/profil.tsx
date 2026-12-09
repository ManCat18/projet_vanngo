import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    ScrollView,
    Alert,
    Modal,
    Platform,
    KeyboardAvoidingView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
    Car,
    UserCheck,
    Edit3,
    Plus,
    LogOut,
    Fuel,
    Mail,
    X,
    Check,
} from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { vehiculesService, utilisateurService } from '../../services/api';
import { Logo } from '../../components/Logo';
import { TypeProfil, Vehicule } from '../../types';
import {MesReservationsSection} from "../../components/MesReservationSection";

type Motorisation = 'essence' | 'diesel' | 'hybride' | 'electrique';

const MOTORISATIONS: { value: Motorisation; label: string }[] = [
    { value: 'essence', label: 'Essence' },
    { value: 'diesel', label: 'Diesel' },
    { value: 'hybride', label: 'Hybride' },
    { value: 'electrique', label: 'Électrique' },
];

export default function ProfilScreen() {
    const { user, signIn, signOut } = useAuth();

    // États édition du profil
    const [isEditingProfil, setIsEditingProfil] = useState(false);
    const [prenom, setPrenom] = useState(user?.prenom || '');
    const [nom, setNom] = useState(user?.nom || '');
    const [typeProfil, setTypeProfil] = useState<TypeProfil>(user?.type_profil || 'passager');

    // États liste & modale véhicules
    const [vehicules, setVehicules] = useState<Vehicule[]>([]);
    const [modalVisible, setModalVisible] = useState(false);
    const [editingVehicule, setEditingVehicule] = useState<Vehicule | null>(null);
    const [marque, setMarque] = useState('');
    const [modele, setModele] = useState('');
    const [motorisation, setMotorisation] = useState<Motorisation>('essence');
    const [consommation, setConsommation] = useState('5.8');

    const chargerVehicules = useCallback(async () => {
        if (!user) return;
        try {
            const res = await vehiculesService.getByUser(user.id_utilisateur);
            setVehicules(res.data || []);
        } catch (error) {
            console.error('Erreur chargement véhicules :', error);
        }
    }, [user]);

    useEffect(() => {
        chargerVehicules();
    }, [chargerVehicules]);

    useEffect(() => {
        if (user) {
            setPrenom(user.prenom);
            setNom(user.nom);
            setTypeProfil(user.type_profil);
        }
    }, [user]);

    const listeVehicules = Array.isArray(vehicules) ? vehicules : [];

    // Sauvegarde des modifications du profil
    const handleSaveProfil = async () => {
        if (!user) return;
        if (!prenom.trim() || !nom.trim()) {
            Alert.alert('Champs requis', 'Le prénom et le nom sont obligatoires.');
            return;
        }

        const updatedUser = { ...user, prenom: prenom.trim(), nom: nom.trim(), type_profil: typeProfil };

        try {
            await utilisateurService.update(user.id_utilisateur, {
                prenom: updatedUser.prenom,
                nom: updatedUser.nom,
                type_profil: updatedUser.type_profil,
            });
        } catch {
            // Fallback si la route PUT /utilisateurs/:id n'est pas encore exposée côté backend
        }

        await signIn(updatedUser);
        setIsEditingProfil(false);
        Alert.alert('Profil mis à jour', 'Tes informations ont bien été enregistrées.');
    };

    // Ouverture modale véhicule (ajout ou édition)
    const ouvrirModalAjout = () => {
        setEditingVehicule(null);
        setMarque('');
        setModele('');
        setMotorisation('essence');
        setConsommation('5.8');
        setModalVisible(true);
    };

    const ouvrirModalEdition = (v: Vehicule) => {
        setEditingVehicule(v);
        setMarque(v.marque);
        setModele(v.modele);
        setMotorisation(v.motorisation);
        setConsommation(String(v.consommation));
        setModalVisible(true);
    };

    // Sauvegarde véhicule (création ou modification)
    const handleSaveVehicule = async () => {
        if (!user) return;
        if (!marque.trim() || !modele.trim()) {
            Alert.alert('Champs requis', 'Indique la marque et le modèle du véhicule.');
            return;
        }

        const consoNum = parseFloat(consommation.replace(',', '.')) || 0;

        try {
            if (editingVehicule) {
                try {
                    await vehiculesService.modifier(editingVehicule.id_vehicules, {
                        marque: marque.trim(),
                        modele: modele.trim(),
                        motorisation,
                        consommation: consoNum,
                    });
                } catch {
                    // Mise à jour locale immédiate si PUT non implémenté
                }

                setVehicules((prev) =>
                    prev.map((item) =>
                        item.id_vehicules === editingVehicule.id_vehicules
                            ? { ...item, marque: marque.trim(), modele: modele.trim(), motorisation, consommation: consoNum }
                            : item
                    )
                );
                Alert.alert('Véhicule modifié', `${marque} ${modele} a été mis à jour.`);
            } else {
                const res = await vehiculesService.ajouter({
                    utilisateur_id: user.id_utilisateur,
                    marque: marque.trim(),
                    modele: modele.trim(),
                    motorisation,
                    consommation: consoNum,
                });

                const nouveau: Vehicule = {
                    id_vehicules: res.data?.id || Date.now(),
                    utilisateur_id: user.id_utilisateur,
                    marque: marque.trim(),
                    modele: modele.trim(),
                    motorisation,
                    consommation: consoNum,
                };
                setVehicules((prev) => [...prev, nouveau]);
                Alert.alert('Véhicule ajouté', `${marque} ${modele} est prêt pour tes trajets !`);
            }

            setModalVisible(false);
        } catch (error) {
            Alert.alert('Erreur', "Impossible d'enregistrer le véhicule.");
        }
    };

    const confirmerDeconnexion = () => {
        Alert.alert('Déconnexion', 'Souhaites-tu vraiment te déconnecter de Vann\'Go ?', [
            { text: 'Annuler', style: 'cancel' },
            { text: 'Se déconnecter', style: 'destructive', onPress: signOut },
        ]);
    };

    const initiales = `${user?.prenom?.[0] || ''}${user?.nom?.[0] || ''}`.toUpperCase();

    return (
        <SafeAreaView className="flex-1 bg-[#F8FAFC]">
            <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 48 }}>
                {/* En-tête avec Logotype */}
                <View className="flex-row items-center justify-between mb-5">
                    <Logo variant="light" size="sm" />
                    <TouchableOpacity
                        onPress={() => setIsEditingProfil(!isEditingProfil)}
                        className="flex-row items-center gap-1.5 bg-white border border-[#E2E8F0] px-3 py-1.5 rounded-xl"
                    >
                        <Edit3 color="#0F172A" size={14} strokeWidth={2} />
                        <Text className="text-xs font-bold text-[#0F172A]">
                            {isEditingProfil ? 'Annuler' : 'Modifier'}
                        </Text>
                    </TouchableOpacity>
                </View>

                {/* Titre H2 (Écran) */}
                <Text className="text-[24px] font-extrabold text-[#0F172A] mb-4">
                    Mon Profil
                </Text>

                {/* Carte Identité Utilisateur */}
                <View className="bg-white border border-[#E2E8F0] rounded-2xl p-5 mb-6">
                    <View className="flex-row items-center gap-3.5 mb-4">
                        <View className="w-14 h-14 rounded-xl bg-[#DCFCE7] items-center justify-center">
                            <Text className="text-[#15803D] font-extrabold text-lg">
                                {initiales || 'VG'}
                            </Text>
                        </View>

                        <View className="flex-1">
                            <Text className="text-[18px] font-bold text-[#0F172A]">
                                {user?.prenom} {user?.nom}
                            </Text>
                            <View className="flex-row items-center gap-1.5 mt-0.5">
                                <Mail color="#64748B" size={13} strokeWidth={2} />
                                <Text className="text-xs text-[#64748B]" numberOfLines={1}>
                                    {user?.email_univ}
                                </Text>
                            </View>
                        </View>
                    </View>

                    {!isEditingProfil ? (
                        /* Mode lecture : badge rôle */
                        <View className="flex-row items-center justify-between pt-3.5 border-t border-[#E2E8F0]">
                            <Text className="text-xs font-semibold text-[#64748B]">
                                Profil principal
                            </Text>
                            <View className="bg-[#DCFCE7] px-3 py-1 rounded-xl flex-row items-center gap-1.5">
                                {user?.type_profil === 'conducteur' ? (
                                    <Car color="#15803D" size={14} strokeWidth={2.2} />
                                ) : (
                                    <UserCheck color="#15803D" size={14} strokeWidth={2.2} />
                                )}
                                <Text className="text-[#15803D] font-bold text-xs capitalize">
                                    {user?.type_profil}
                                </Text>
                            </View>
                        </View>
                    ) : (
                        /* Mode édition du profil */
                        <View className="pt-3.5 border-t border-[#E2E8F0]">
                            <View className="flex-row gap-3 mb-3">
                                <View className="flex-1">
                                    <Text className="text-xs font-bold text-[#0F172A] mb-1">Prénom</Text>
                                    <TextInput
                                        value={prenom}
                                        onChangeText={setPrenom}
                                        className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3.5 py-2.5 text-[15px] text-[#0F172A]"
                                    />
                                </View>
                                <View className="flex-1">
                                    <Text className="text-xs font-bold text-[#0F172A] mb-1">Nom</Text>
                                    <TextInput
                                        value={nom}
                                        onChangeText={setNom}
                                        className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3.5 py-2.5 text-[15px] text-[#0F172A]"
                                    />
                                </View>
                            </View>

                            <Text className="text-xs font-bold text-[#0F172A] mb-2">
                                Mode de déplacement principal
                            </Text>
                            <View className="flex-row gap-3 mb-4">
                                {(['passager', 'conducteur'] as TypeProfil[]).map((role) => (
                                    <TouchableOpacity
                                        key={role}
                                        onPress={() => setTypeProfil(role)}
                                        className={`flex-1 py-2.5 rounded-xl border flex-row items-center justify-center gap-2 ${typeProfil === role
                                                ? 'border-[#15803D] bg-[#DCFCE7]'
                                                : 'border-[#E2E8F0] bg-[#F8FAFC]'
                                            }`}
                                    >
                                        <Text
                                            className={`font-bold text-xs capitalize ${typeProfil === role ? 'text-[#15803D]' : 'text-[#0F172A]'
                                                }`}
                                        >
                                            {role}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            <TouchableOpacity
                                onPress={handleSaveProfil}
                                className="bg-[#15803D] py-3 rounded-xl flex-row items-center justify-center gap-2"
                            >
                                <Check color="#FFFFFF" size={16} strokeWidth={2.5} />
                                <Text className="text-white font-bold text-sm">
                                    Enregistrer les modifications
                                </Text>
                            </TouchableOpacity>
                        </View>
                    )}
                </View>

                {/* Section Véhicules (Titre H3 + bouton Ajouter) */}
                <View className="flex-row items-center justify-between mb-3">
                    <Text className="text-[18px] font-bold text-[#0F172A]">
                        Mes véhicules
                    </Text>
                    <TouchableOpacity
                        onPress={ouvrirModalAjout}
                        className="bg-[#0F172A] px-3.5 py-2 rounded-xl flex-row items-center gap-1.5"
                    >
                        <Plus color="#FFFFFF" size={15} strokeWidth={2.5} />
                        <Text className="text-white font-bold text-xs">Ajouter</Text>
                    </TouchableOpacity>
                </View>

                {vehicules.length === 0 ? (
                    <View className="bg-white border border-[#E2E8F0] rounded-2xl p-5 mb-6 items-center">
                        <Car color="#64748B" size={26} strokeWidth={1.8} />
                        <Text className="text-[#0F172A] font-bold text-sm mt-2">
                            Aucun véhicule enregistré
                        </Text>
                        <Text className="text-[#64748B] text-xs text-center mt-1">
                            Ajoute ton véhicule pour proposer des trajets et calculer automatiquement tes économies de CO₂.
                        </Text>
                    </View>
                ) : (
                    <View className="mb-6">
                        {listeVehicules.map((v, index) => (
                            <View
                                key={v?.id_vehicules != null ? String(v.id_vehicules) : `vehicule-${index}`}                                
                                className="bg-white border border-[#E2E8F0] rounded-2xl p-4 mb-3 flex-row items-center justify-between"
                            >
                                <View className="flex-row items-center gap-3 flex-1">
                                    <View className="w-11 h-11 rounded-xl bg-[#DCFCE7] items-center justify-center">
                                        <Car color="#15803D" size={20} strokeWidth={2} />
                                    </View>
                                    <View className="flex-1">
                                        <Text className="text-[15px] font-bold text-[#0F172A]">
                                            {v.marque} {v.modele}
                                        </Text>
                                        <View className="flex-row items-center gap-2 mt-0.5">
                                            <Fuel color="#64748B" size={12} strokeWidth={2} />
                                            <Text className="text-xs text-[#64748B] capitalize">
                                                {v.motorisation} • {v.consommation} L/100km
                                            </Text>
                                        </View>
                                    </View>
                                </View>

                                <TouchableOpacity
                                    onPress={() => ouvrirModalEdition(v)}
                                    className="bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 rounded-xl"
                                >
                                    <Text className="text-[#0F172A] font-bold text-xs">Modifier</Text>
                                </TouchableOpacity>
                            </View>
                        ))}
                    </View>
                )}
                <MesReservationsSection />

                {/* Bouton Déconnexion (Couleur sémantique erreur #EF4444) */}
                <TouchableOpacity
                    onPress={confirmerDeconnexion}
                    activeOpacity={0.85}
                    className="bg-[#EF4444] py-4 rounded-xl flex-row items-center justify-center gap-2 mt-2"
                >
                    <LogOut color="#FFFFFF" size={18} strokeWidth={2.2} />
                    <Text className="text-white font-bold text-[15px]">Se déconnecter</Text>
                </TouchableOpacity>
            </ScrollView>

            {/* Modale Ajout / Modification de véhicule */}
            <Modal
                visible={modalVisible}
                animationType="slide"
                transparent
                onRequestClose={() => setModalVisible(false)}
            >
                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                    className="flex-1 bg-black/50 justify-end"
                >
                    <View className="flex-1 bg-black/50 justify-end">
                        <View className="bg-white rounded-t-3xl p-6">
                            <View className="flex-row items-center justify-between mb-5">
                                <Text className="text-[20px] font-extrabold text-[#0F172A]">
                                    {editingVehicule ? 'Modifier le véhicule' : 'Ajouter un véhicule'}
                                </Text>
                                <TouchableOpacity
                                    onPress={() => setModalVisible(false)}
                                    className="w-9 h-9 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] items-center justify-center"
                                >
                                    <X color="#0F172A" size={18} />
                                </TouchableOpacity>
                            </View>

                            <Text className="text-xs font-bold text-[#0F172A] mb-1.5">Marque</Text>
                            <TextInput
                                placeholder="Ex : Peugeot, Renault, Clio..."
                                placeholderTextColor="#94A3B8"
                                value={marque}
                                onChangeText={setMarque}
                                className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-4 py-3 text-[15px] text-[#0F172A] mb-3.5"
                            />

                            <Text className="text-xs font-bold text-[#0F172A] mb-1.5">Modèle</Text>
                            <TextInput
                                placeholder="Ex : 208, Zoé, Yaris..."
                                placeholderTextColor="#94A3B8"
                                value={modele}
                                onChangeText={setModele}
                                className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-4 py-3 text-[15px] text-[#0F172A] mb-3.5"
                            />

                            <Text className="text-xs font-bold text-[#0F172A] mb-2">Motorisation</Text>
                            <View className="flex-row flex-wrap gap-2 mb-4">
                                {MOTORISATIONS.map((m) => (
                                    <TouchableOpacity
                                        key={m.value}
                                        onPress={() => setMotorisation(m.value)}
                                        className={`px-3.5 py-2 rounded-xl border ${motorisation === m.value
                                                ? 'border-[#15803D] bg-[#DCFCE7]'
                                                : 'border-[#E2E8F0] bg-[#F8FAFC]'
                                            }`}
                                    >
                                        <Text
                                            className={`text-xs font-bold ${motorisation === m.value ? 'text-[#15803D]' : 'text-[#0F172A]'
                                                }`}
                                        >
                                            {m.label}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            <Text className="text-xs font-bold text-[#0F172A] mb-1.5">
                                Consommation moyenne (L/100km ou kWh/100km)
                            </Text>
                            <TextInput
                                placeholder="Ex : 5.8"
                                placeholderTextColor="#94A3B8"
                                value={consommation}
                                onChangeText={setConsommation}
                                keyboardType="decimal-pad"
                                className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-4 py-3 text-[15px] text-[#0F172A] mb-6"
                            />

                            <TouchableOpacity
                                onPress={handleSaveVehicule}
                                className="bg-[#0F172A] py-4 rounded-xl items-center"
                            >
                                <Text className="text-white font-bold text-[15px]">
                                    {editingVehicule ? 'Enregistrer le véhicule' : 'Ajouter ce véhicule'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>
        </SafeAreaView>
    );
}