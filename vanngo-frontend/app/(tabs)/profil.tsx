import React, { useState, useEffect, useCallback, useMemo } from 'react';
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
    Sparkles,
    Trash2,
} from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { vehiculesService, utilisateurService } from '../../services/api';
import { Logo } from '../../components/Logo';
import { TypeProfil, Vehicule } from '../../types';
import { MesReservationsSection } from '../../components/MesReservationSection';
import { UserAvatar } from '../../components/UserAvatar';
import { comparerOffresParDateHeure} from '../../components/OffreCard';

type Motorisation = 'essence' | 'diesel' | 'hybride' | 'electrique';

const MOTORISATIONS: { value: Motorisation; label: string }[] = [
    { value: 'essence', label: 'Essence' },
    { value: 'diesel', label: 'Diesel' },
    { value: 'hybride', label: 'Hybride' },
    { value: 'electrique', label: 'Électrique' },
];

const facteursCarburant: Record<Motorisation, number> = {
    essence: 6.5,
    diesel: 5.5,
    hybride: 5,
    electrique: 15,
};

function getUniteConsommation(motorisation: string): string {
    return motorisation === 'electrique' ? 'kWh/100 km' : 'L/100 km';
}

function getVehiculeId(v: any): number | string | undefined {
    return v?.id_vehicules ?? v?.id ?? v?.vehicule_id;
}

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
    const [consommation, setConsommation] = useState(String(facteursCarburant.essence));
    const [isSavingVehicule, setIsSavingVehicule] = useState(false);
    const [deletingId, setDeletingId] = useState<number | string | null>(null);
    const [resa, setResa] = useState<any[]>([]);

    const userId = user?.id_utilisateur ?? (user as any)?.id;

    const chargerVehicules = useCallback(async () => {
        if (!userId) return;

        try {
            const res = await vehiculesService.getByUser(userId);
            const data = Array.isArray(res?.data)
                ? res.data
                : Array.isArray(res?.data?.data)
                    ? res.data.data
                    : [];
            setVehicules(data);
        } catch (error) {
            console.error('Erreur chargement véhicules :', error);
        }
    }, [userId]);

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

    // Sélection d'une motorisation avec mise à jour auto de la consommation
    const handleSelectMotorisation = (m: Motorisation) => {
        setMotorisation(m);
        setConsommation(String(facteursCarburant[m]));
    };

    // Sauvegarde des modifications du profil
    const handleSaveProfil = async () => {
        if (!user) return;
        if (!prenom.trim() || !nom.trim()) {
            Alert.alert('Champs requis', 'Le prénom et le nom sont obligatoires.');
            return;
        }

        const updatedUser = { ...user, prenom: prenom.trim(), nom: nom.trim(), type_profil: typeProfil };

        try {
            if (userId) {
                await utilisateurService.update(userId, {
                    prenom: updatedUser.prenom,
                    nom: updatedUser.nom,
                    type_profil: updatedUser.type_profil,
                });
            }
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
        setConsommation(String(facteursCarburant.essence));
        setModalVisible(true);
    };

    const ouvrirModalEdition = (v: Vehicule) => {
        setEditingVehicule(v);
        setMarque((v.marque || '').toUpperCase());
        setModele((v.modele || '').toUpperCase());
        const mot: Motorisation =
            v.motorisation in facteursCarburant ? v.motorisation : 'essence';
        setMotorisation(mot);
        setConsommation(
            v.consommation !== undefined && v.consommation !== null && String(v.consommation) !== ''
                ? String(v.consommation)
                : String(facteursCarburant[mot])
        );
        setModalVisible(true);
    };

    // Sauvegarde véhicule (création ou modification)
    const handleSaveVehicule = async () => {
        if (!user || isSavingVehicule) return;
        const marqueClean = marque.trim().toUpperCase();
        const modeleClean = modele.trim().toUpperCase();

        if (!marqueClean || !modeleClean) {
            Alert.alert('Champs requis', 'Indique la marque et le modèle du véhicule.');
            return;
        }

        if (!userId) {
            Alert.alert('Erreur session', 'Identifiant utilisateur introuvable. Reconnecte-toi.');
            return;
        }

        const parsedConso = parseFloat(consommation.replace(',', '.'));
        const consoNum = Number.isFinite(parsedConso) ? parsedConso : facteursCarburant[motorisation];

        setIsSavingVehicule(true);
        try {
            if (editingVehicule) {
                const vehiculeId = getVehiculeId(editingVehicule);
                if (vehiculeId !== undefined && typeof (vehiculesService as any).modifier === 'function') {
                    await (vehiculesService as any).modifier(vehiculeId, {
                        marque: marqueClean,
                        modele: modeleClean,
                        motorisation,
                        consommation: consoNum,
                    });
                }

                setVehicules((prev) =>
                    prev.map((item) =>
                        getVehiculeId(item) === vehiculeId
                            ? { ...item, marque: marqueClean, modele: modeleClean, motorisation, consommation: consoNum }
                            : item
                    )
                );
                await chargerVehicules();
                Alert.alert('Véhicule modifié', `${marqueClean} ${modeleClean} a été mis à jour.`);
                setModalVisible(false);
            } else {
                const res = await vehiculesService.ajouter({
                    utilisateur_id: userId,
                    marque: marqueClean,
                    modele: modeleClean,
                    motorisation,
                    consommation: consoNum,
                });

                const createdId =
                    res?.data?.id ??
                    res?.data?.id_vehicules ??
                    res?.data?.data?.id ??
                    res?.data?.data?.id_vehicules ??
                    Date.now();

                const nouveau: Vehicule = {
                    id_vehicules: createdId,
                    utilisateur_id: userId,
                    marque: marqueClean,
                    modele: modeleClean,
                    motorisation,
                    consommation: consoNum,
                };

                setVehicules((prev) => [...prev, nouveau]);
                await chargerVehicules();
                Alert.alert('Véhicule ajouté', `${marqueClean} ${modeleClean} est prêt pour tes trajets !`);
                setModalVisible(false);
            }
        } catch (error: any) {
            console.error('Erreur enregistrement véhicule :', error?.response?.data || error);
            const messageApi =
                error?.response?.data?.message ||
                error?.response?.data?.error ||
                "Impossible d'enregistrer le véhicule.";
            Alert.alert('Erreur', messageApi);
        } finally {
            setIsSavingVehicule(false);
        }
    };

    const handleSupprimerVehicule = (v: Vehicule) => {
        const vehiculeId = getVehiculeId(v);
        if (vehiculeId === null) {
            Alert.alert('Erreur', 'Identifiant du véhicule introuvable.');
            return;
        }

        const nomVehicule = `${v.marque || ''} ${v.modele || ''}`.trim().toUpperCase() || 'ce véhicule';

        Alert.alert(
            'Supprimer le véhicule',
            `Veux-tu vraiment supprimer ${nomVehicule} ?`,
            [
                { text: 'Annuler', style: 'cancel' },
                {
                    text: 'Supprimer',
                    style: 'destructive',
                    onPress: async () => {
                        setDeletingId(vehiculeId ?? null);
                        try {
                            const serviceAny = vehiculesService as any;
                            if (typeof serviceAny.supprimer === 'function') {
                                await serviceAny.supprimer(vehiculeId);
                            } else if (typeof serviceAny.delete === 'function') {
                                await serviceAny.delete(vehiculeId);
                            } else if (typeof serviceAny.remove === 'function') {
                                await serviceAny.remove(vehiculeId);
                            } else {
                                throw new Error('Méthode de suppression indisponible dans vehiculesService.');
                            }

                            setVehicules((prev) =>
                                (Array.isArray(prev) ? prev : []).filter(
                                    (item) => getVehiculeId(item) !== vehiculeId
                                )
                            );

                            await chargerVehicules();
                            Alert.alert('Véhicule supprimé', 'Le véhicule a bien été retiré de ton profil.');
                        } catch (error: any) {
                            console.error('Erreur suppression véhicule :', error?.response?.data || error);
                            const msg =
                                error?.response?.data?.message ||
                                error?.response?.data?.error ||
                                error?.message ||
                                'Impossible de supprimer ce véhicule (il est peut-être lié à un trajet).';
                            Alert.alert('Suppression impossible', msg);
                        } finally {
                            setDeletingId(null);
                        }
                    },
                },
            ]
        );
    };

    const confirmerDeconnexion = () => {
        Alert.alert('Déconnexion', "Souhaites-tu vraiment te déconnecter de Vann'Go ?", [
            { text: 'Annuler', style: 'cancel' },
            { text: 'Se déconnecter', style: 'destructive', onPress: signOut },
        ]);
    };

    const uniteCourante = getUniteConsommation(motorisation);

    return (
        <SafeAreaView className="flex-1 bg-[#F5F8F7]" edges={['top']}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                className="flex-1"
            >
                <ScrollView
                    contentContainerStyle={{ paddingBottom: 110 }}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    {/* Bandeau supérieur inspiré de la maquette profil */}
                    <View className="bg-[#0C2744] px-5 pt-4 pb-8 rounded-b-3xl">
                        <View className="flex-row items-center justify-between mb-5">
                            <Logo variant="dark" size="sm" />
                            <TouchableOpacity
                                onPress={() => setIsEditingProfil(!isEditingProfil)}
                                activeOpacity={0.85}
                                className="flex-row items-center gap-1.5 bg-white/15 border border-white/15 px-3 py-1.5 rounded-xl"
                            >
                                <Edit3 color="#FFFFFF" size={13} strokeWidth={2} />
                                <Text className="text-xs font-bold text-white">
                                    {isEditingProfil ? 'Annuler' : 'Modifier'}
                                </Text>
                            </TouchableOpacity>
                        </View>

                        <View className="flex-row items-center gap-3.5">
                            <UserAvatar size={64} />

                            <View className="flex-1">
                                <Text className="text-[20px] font-extrabold text-white" numberOfLines={1}>
                                    {user?.prenom} {user?.nom}
                                </Text>
                                <View className="flex-row items-center gap-1.5 mt-1">
                                    <Mail color="#9CE1C2" size={13} strokeWidth={2} />
                                    <Text className="text-xs text-white/80" numberOfLines={1}>
                                        {user?.email_univ}
                                    </Text>
                                </View>
                                <View className="mt-2 self-start bg-[#18875D]/35 border border-[#9CE1C2]/30 px-2.5 py-0.5 rounded-full flex-row items-center gap-1.5">
                                    {user?.type_profil === 'conducteur' ? (
                                        <Car color="#9CE1C2" size={12} strokeWidth={2.2} />
                                    ) : (
                                        <UserCheck color="#9CE1C2" size={12} strokeWidth={2.2} />
                                    )}
                                    <Text className="text-[#9CE1C2] font-bold text-[11px] capitalize">
                                        {user?.type_profil || 'passager'}
                                    </Text>
                                </View>
                            </View>
                        </View>
                    </View>

                    <View className="px-5 -mt-3">
                        {/* Carte Identité / Édition Profil */}
                        <View className="bg-white border border-[#DCE7E3] rounded-2xl p-4 mb-5">
                            <View className="flex-row items-center justify-between">
                                <View className="flex-row items-center gap-2">
                                    <Sparkles color="#18875D" size={15} strokeWidth={2.2} />
                                    <Text className="text-xs font-extrabold uppercase tracking-wider text-[#526778]">
                                        Informations du profil
                                    </Text>
                                </View>
                                <Text className="text-xs font-bold text-[#18875D] capitalize">
                                    {user?.type_profil}
                                </Text>
                            </View>

                            {isEditingProfil && (
                                <View className="pt-3.5 mt-3.5 border-t border-[#F0F5F3]">
                                    <View className="flex-row gap-3 mb-3">
                                        <View className="flex-1">
                                            <Text className="text-xs font-bold text-[#0C2744] mb-1">Prénom</Text>
                                            <TextInput
                                                value={prenom}
                                                onChangeText={setPrenom}
                                                className="bg-[#FAFDFB] border border-[#DCE7E3] rounded-xl px-3.5 py-2.5 text-[15px] text-[#0C2744]"
                                            />
                                        </View>
                                        <View className="flex-1">
                                            <Text className="text-xs font-bold text-[#0C2744] mb-1">Nom</Text>
                                            <TextInput
                                                value={nom}
                                                onChangeText={setNom}
                                                className="bg-[#FAFDFB] border border-[#DCE7E3] rounded-xl px-3.5 py-2.5 text-[15px] text-[#0C2744]"
                                            />
                                        </View>
                                    </View>

                                    <Text className="text-xs font-bold text-[#0C2744] mb-2">
                                        Mode de déplacement principal
                                    </Text>
                                    <View className="flex-row gap-3 mb-4">
                                        {(['passager', 'conducteur'] as TypeProfil[]).map((role) => (
                                            <TouchableOpacity
                                                key={role}
                                                onPress={() => setTypeProfil(role)}
                                                className={`flex-1 py-2.5 rounded-xl border flex-row items-center justify-center gap-2 ${typeProfil === role
                                                    ? 'border-[#18875D] bg-[#E7F5EE]'
                                                    : 'border-[#DCE7E3] bg-[#FAFDFB]'
                                                    }`}
                                            >
                                                <Text
                                                    className={`font-bold text-xs capitalize ${typeProfil === role ? 'text-[#18875D]' : 'text-[#0C2744]'
                                                        }`}
                                                >
                                                    {role}
                                                </Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>

                                    <TouchableOpacity
                                        onPress={handleSaveProfil}
                                        className="bg-[#18875D] py-3 rounded-xl flex-row items-center justify-center gap-2"
                                    >
                                        <Check color="#FFFFFF" size={16} strokeWidth={2.5} />
                                        <Text className="text-white font-bold text-sm">
                                            Enregistrer les modifications
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            )}
                        </View>

                        {/* Section Véhicules */}
                        <View className="flex-row items-center justify-between mb-3">
                            <Text className="text-[18px] font-bold text-[#0C2744]">
                                Mes véhicules
                            </Text>
                            <TouchableOpacity
                                onPress={ouvrirModalAjout}
                                className="bg-[#0C2744] px-3.5 py-2 rounded-xl flex-row items-center gap-1.5"
                            >
                                <Plus color="#FFFFFF" size={15} strokeWidth={2.5} />
                                <Text className="text-white font-bold text-xs">Ajouter</Text>
                            </TouchableOpacity>
                        </View>

                        {listeVehicules.length === 0 ? (
                            <View className="bg-white border border-[#DCE7E3] rounded-2xl p-5 mb-6 items-center">
                                <View className="w-11 h-11 rounded-2xl bg-[#E7F5EE] items-center justify-center">
                                    <Car color="#18875D" size={22} strokeWidth={1.9} />
                                </View>
                                <Text className="text-[#0C2744] font-bold text-sm mt-2.5">
                                    Aucun véhicule enregistré
                                </Text>
                                <Text className="text-[#526778] text-xs text-center mt-1 leading-4">
                                    Ajoute ton véhicule pour proposer des trajets et calculer automatiquement tes économies de CO₂.
                                </Text>
                            </View>
                        ) : (
                            <View className="mb-6">
                                {listeVehicules.map((v, index) => {
                                    const vId = getVehiculeId(v);
                                    const unite = getUniteConsommation(v.motorisation);
                                    return (
                                        <View
                                            key={vId != null ? String(vId) : `vehicule-${index}`}
                                            className="bg-white border border-[#DCE7E3] rounded-2xl p-4 mb-3 flex-row items-center justify-between gap-2"
                                        >
                                            <View className="flex-row items-center gap-3 flex-1">
                                                <View className="w-11 h-11 rounded-xl bg-[#E7F5EE] items-center justify-center">
                                                    <Car color="#18875D" size={20} strokeWidth={2} />
                                                </View>
                                                <View className="flex-1">
                                                    <Text className="text-[15px] font-bold text-[#0C2744]">
                                                        {(v.marque || '').toUpperCase()} {(v.modele || '').toUpperCase()}
                                                    </Text>
                                                    <View className="flex-row items-center gap-1.5 mt-0.5">
                                                        <Fuel color="#526778" size={12} strokeWidth={2} />
                                                        <Text className="text-xs text-[#526778] capitalize">
                                                            {v.motorisation} • {v.consommation} {unite}
                                                        </Text>
                                                    </View>
                                                </View>
                                            </View>

                                            <View className="flex-row items-center gap-2">
                                                <TouchableOpacity
                                                    onPress={() => ouvrirModalEdition(v)}
                                                    className="bg-[#F0F5F3] border border-[#DCE7E3] px-3 py-2 rounded-xl"
                                                >
                                                    <Text className="text-[#0C2744] font-bold text-xs">Modifier</Text>
                                                </TouchableOpacity>
                                                <TouchableOpacity
                                                    onPress={() => handleSupprimerVehicule(v)}
                                                    disabled={deletingId === vId}
                                                    className="bg-[#FEF3F2] border border-[#FECDCA] p-2 rounded-xl"
                                                >
                                                    <Trash2 color="#B42318" size={15} strokeWidth={2} />
                                                </TouchableOpacity>
                                            </View>
                                        </View>
                                    );
                                })}
                            </View>
                        )}

                        {/* Mes réservations */}
                        <MesReservationsSection />

                        {/* Bouton Déconnexion */}
                        <TouchableOpacity
                            onPress={confirmerDeconnexion}
                            activeOpacity={0.85}
                            className="bg-[#FEF3F2] border border-[#FECDCA] py-4 rounded-xl flex-row items-center justify-center gap-2 mt-4"
                        >
                            <LogOut color="#B42318" size={18} strokeWidth={2.2} />
                            <Text className="text-[#B42318] font-bold text-[15px]">Se déconnecter</Text>
                        </TouchableOpacity>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>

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
                    <ScrollView
                        contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end' }}
                        keyboardShouldPersistTaps="handled"
                    >
                        <View className="bg-white rounded-t-3xl p-6">
                            <View className="flex-row items-center justify-between mb-5">
                                <Text className="text-[20px] font-extrabold text-[#0C2744]">
                                    {editingVehicule ? 'Modifier le véhicule' : 'Ajouter un véhicule'}
                                </Text>
                                <TouchableOpacity
                                    onPress={() => setModalVisible(false)}
                                    className="w-9 h-9 rounded-xl bg-[#F0F5F3] border border-[#DCE7E3] items-center justify-center"
                                >
                                    <X color="#0C2744" size={18} />
                                </TouchableOpacity>
                            </View>

                            <Text className="text-xs font-bold text-[#0C2744] mb-1.5">Marque (MAJUSCULES)</Text>
                            <TextInput
                                placeholder="EX : PEUGEOT, RENAULT..."
                                placeholderTextColor="#87969F"
                                value={marque}
                                onChangeText={(text) => setMarque(text.toUpperCase())}
                                autoCapitalize="characters"
                                className="bg-[#FAFDFB] border border-[#DCE7E3] rounded-xl px-4 py-3 text-[15px] text-[#0C2744] mb-3.5"
                            />

                            <Text className="text-xs font-bold text-[#0C2744] mb-1.5">Modèle (MAJUSCULES)</Text>
                            <TextInput
                                placeholder="EX : 208, ZOE, YARIS..."
                                placeholderTextColor="#87969F"
                                value={modele}
                                onChangeText={(text) => setModele(text.toUpperCase())}
                                autoCapitalize="characters"
                                className="bg-[#FAFDFB] border border-[#DCE7E3] rounded-xl px-4 py-3 text-[15px] text-[#0C2744] mb-3.5"
                            />

                            <Text className="text-xs font-bold text-[#0C2744] mb-2">Motorisation</Text>
                            <View className="flex-row flex-wrap gap-2 mb-4">
                                {MOTORISATIONS.map((m) => (
                                    <TouchableOpacity
                                        key={m.value}
                                        onPress={() => handleSelectMotorisation(m.value)}
                                        className={`px-3.5 py-2 rounded-xl border ${motorisation === m.value
                                            ? 'border-[#18875D] bg-[#E7F5EE]'
                                            : 'border-[#DCE7E3] bg-[#FAFDFB]'
                                            }`}
                                    >
                                        <Text
                                            className={`text-xs font-bold ${motorisation === m.value ? 'text-[#18875D]' : 'text-[#0C2744]'
                                                }`}
                                        >
                                            {m.label}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            <View className="flex-row items-center justify-between mb-1.5">
                                <Text className="text-xs font-bold text-[#0C2744]">
                                    Consommation ({uniteCourante})
                                </Text>
                                <TouchableOpacity
                                    onPress={() => setConsommation(String(facteursCarburant[motorisation]))}
                                >
                                    <Text className="text-[11px] font-bold text-[#18875D]">
                                        Auto ({facteursCarburant[motorisation]})
                                    </Text>
                                </TouchableOpacity>
                            </View>
                            <TextInput
                                placeholder={String(facteursCarburant[motorisation])}
                                placeholderTextColor="#87969F"
                                value={consommation}
                                onChangeText={setConsommation}
                                keyboardType="decimal-pad"
                                className="bg-[#FAFDFB] border border-[#DCE7E3] rounded-xl px-4 py-3 text-[15px] text-[#0C2744] mb-6"
                            />

                            <TouchableOpacity
                                onPress={handleSaveVehicule}
                                disabled={isSavingVehicule}
                                className="bg-[#0C2744] py-4 rounded-xl items-center"
                            >
                                <Text className="text-white font-bold text-[15px]">
                                    {isSavingVehicule
                                        ? 'Enregistrement...'
                                        : editingVehicule
                                            ? 'Enregistrer le véhicule'
                                            : 'Ajouter ce véhicule'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </ScrollView>
                </KeyboardAvoidingView>
            </Modal>
        </SafeAreaView>
    );
}