import React, { useEffect, useState, useCallback } from 'react';
import {
    View,
    Text,
    FlatList,
    RefreshControl,
    ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Leaf, Route, Car, Award, Calendar } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { historiqueService } from '../../services/api';
import { Logo } from '../../components/Logo';
import { HistoriqueTrajet } from '../../types';

export default function ImpactDashboardScreen() {
    const { user } = useAuth();
    const [historique, setHistorique] = useState<HistoriqueTrajet[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const chargerHistorique = useCallback(async () => {
        if (!user) return;
        try {
            const res = await historiqueService.getByUser(user.id_utilisateur);
            setHistorique(res.data || []);
        } catch (error) {
            console.error('Erreur chargement historique CO2 :', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [user]);

    useEffect(() => {
        chargerHistorique();
    }, [chargerHistorique]);

    const onRefresh = () => {
        setRefreshing(true);
        chargerHistorique();
    };

    // Calculs des indicateurs du tableau de bord
    const totalCo2 = historique
        .reduce((acc, item) => acc + Number(item.co2_economise || 0), 0)
        .toFixed(1);

    const totalKm = historique
        .reduce((acc, item) => acc + Number(item.distance_km || 0), 0)
        .toFixed(0);

    const nbTrajets = historique.length;

    // Équivalence concrète pour la communauté étudiante (1 arbre absorbe ~25 kg CO2/an)
    const equivalenceArbres = (Number(totalCo2) / 25).toFixed(1);

    const formaterDate = (dateStr: string) => {
        if (!dateStr) return 'Trajet récent';
        const d = new Date(dateStr);
        return d.toLocaleDateString('fr-FR', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
        });
    };

    return (
        <SafeAreaView className="flex-1 bg-[#F8FAFC]">
            <FlatList
                data={historique}
                keyExtractor={(item) => item.id_historique.toString()}
                contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        tintColor="#15803D"
                    />
                }
                ListHeaderComponent={
                    <View className="mb-4">
                        {/* En-tête avec Logotype */}
                        <View className="flex-row items-center justify-between mb-5">
                            <Logo variant="light" size="sm" />
                            <View className="bg-[#DCFCE7] px-3 py-1.5 rounded-xl flex-row items-center gap-1.5">
                                <Award color="#15803D" size={14} strokeWidth={2.2} />
                                <Text className="text-[#15803D] font-bold text-xs">
                                    Éco-campus UBS
                                </Text>
                            </View>
                        </View>

                        {/* Titre H2 (Écran) */}
                        <Text className="text-[24px] font-extrabold text-[#0F172A] mb-1">
                            Mon Impact Écologique
                        </Text>
                        <Text className="text-[14px] text-[#64748B] mb-5">
                            Bilan carbone de tes trajets partagés vers Tohannic
                        </Text>

                        {/* Carte Hero Bilan CO2 (arrondi 24px / rounded-3xl) */}
                        <View className="bg-[#15803D] p-6 rounded-3xl mb-4 shadow-sm">
                            <View className="flex-row items-center justify-between mb-3">
                                <Text className="text-[11px] font-bold uppercase tracking-wider text-[#DCFCE7]">
                                    CO₂ TOTAL ÉCONOMISÉ
                                </Text>
                                <View className="w-9 h-9 rounded-xl bg-white/15 items-center justify-center">
                                    <Leaf color="#FFFFFF" size={18} strokeWidth={2.2} />
                                </View>
                            </View>

                            <View className="flex-row items-baseline gap-2 mb-3">
                                <Text className="text-white text-[42px] font-extrabold leading-tight">
                                    {totalCo2}
                                </Text>
                                <Text className="text-[#DCFCE7] text-xl font-bold">kg</Text>
                            </View>

                            {/* Bandeau d'équivalence */}
                            <View className="bg-[#0F172A]/25 px-3.5 py-2.5 rounded-xl">
                                <Text className="text-white text-xs font-medium">
                                    🌱 Équivaut à <Text className="font-bold">{equivalenceArbres} arbre(s)</Text> préservés sur une année
                                </Text>
                            </View>
                        </View>

                        {/* Grille des 2 KPIs secondaires (Trajets & Kilomètres) */}
                        <View className="flex-row gap-3 mb-6">
                            <View className="flex-1 bg-white border border-[#E2E8F0] rounded-2xl p-4">
                                <View className="w-9 h-9 rounded-xl bg-[#DCFCE7] items-center justify-center mb-2.5">
                                    <Car color="#15803D" size={18} strokeWidth={2} />
                                </View>
                                <Text className="text-[22px] font-extrabold text-[#0F172A]">
                                    {nbTrajets}
                                </Text>
                                <Text className="text-xs font-medium text-[#64748B] mt-0.5">
                                    Trajet{nbTrajets > 1 ? 's' : ''} partagé{nbTrajets > 1 ? 's' : ''}
                                </Text>
                            </View>

                            <View className="flex-1 bg-white border border-[#E2E8F0] rounded-2xl p-4">
                                <View className="w-9 h-9 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] items-center justify-center mb-2.5">
                                    <Route color="#0F172A" size={18} strokeWidth={2} />
                                </View>
                                <Text className="text-[22px] font-extrabold text-[#0F172A]">
                                    {totalKm} km
                                </Text>
                                <Text className="text-xs font-medium text-[#64748B] mt-0.5">
                                    Distance covoiturée
                                </Text>
                            </View>
                        </View>

                        {/* Titre H3 (Section) */}
                        <Text className="text-[18px] font-bold text-[#0F172A] mb-3">
                            Historique des trajets
                        </Text>
                    </View>
                }
                renderItem={({ item }) => (
                    <View className="bg-white border border-[#E2E8F0] rounded-2xl p-4 mb-3 flex-row items-center justify-between">
                        <View className="flex-row items-center gap-3">
                            <View className="w-10 h-10 rounded-xl bg-[#DCFCE7] items-center justify-center">
                                <Leaf color="#15803D" size={18} strokeWidth={2} />
                            </View>
                            <View>
                                <Text className="text-[15px] font-bold text-[#0F172A]">
                                    Trajet de {item.distance_km} km
                                </Text>
                                <View className="flex-row items-center gap-1 mt-0.5">
                                    <Calendar color="#64748B" size={12} strokeWidth={2} />
                                    <Text className="text-xs text-[#64748B]">
                                        {formaterDate(item.date_realisation)}
                                    </Text>
                                </View>
                            </View>
                        </View>

                        {/* Badge CO2 économisé (couleur sémantique succès) */}
                        <View className="bg-[#DCFCE7] px-3 py-1.5 rounded-xl">
                            <Text className="text-[#16A34A] font-extrabold text-xs">
                                -{Number(item.co2_economise).toFixed(1)} kg CO₂
                            </Text>
                        </View>
                    </View>
                )}
                ListEmptyComponent={
                    loading ? (
                        <ActivityIndicator size="large" color="#15803D" className="mt-8" />
                    ) : (
                        <View className="bg-white border border-[#E2E8F0] rounded-2xl p-6 items-center mt-2">
                            <Text className="text-[#0F172A] font-bold text-base mb-1">
                                Aucun trajet enregistré
                            </Text>
                            <Text className="text-[#64748B] text-xs text-center">
                                Réserve ou publie ton premier covoiturage vers Tohannic pour voir ton économie de CO₂ !
                            </Text>
                        </View>
                    )
                }
            />
        </SafeAreaView>
    );
}