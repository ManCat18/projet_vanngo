import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { Clock, Leaf, RefreshCw } from 'lucide-react-native';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { reservationsService, historiqueService } from '../services/api';

function getReservationId(resa: any): number | null {
    const raw = resa?.id_reservation ?? resa?.id ?? resa?.reservation_id;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : null;
}

export function MesReservationsSection() {
    const { user } = useAuth();
    const [reservations, setReservations] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);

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

    const validerTrajetRealise = async (idReservation: number | null) => {
        if (!idReservation) return;
        try {
            await historiqueService.creer({
                reservation_id_reservation: idReservation,
                distance_km: 15,
            });
            Alert.alert(
                'Trajet validé !',
                'Ton économie de CO₂ a été ajoutée à ton tableau de bord Impact.'
            );
            await chargerReservations();
        } catch (e) {
            Alert.alert('Info', 'Trajet déjà comptabilisé ou erreur serveur.');
        }
    };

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
                    return (
                        <View
                            key={resaId != null ? String(resaId) : `reservation-${index}`}
                            className="bg-white border border-[#E2E8F0] rounded-2xl p-4 mb-3"
                        >
                            <View className="flex-row items-center justify-between mb-2">
                                <Text className="text-[15px] font-bold text-[#0F172A] flex-1 pr-2">
                                    {resa.lieu_depart || 'Départ'} {'>'} {resa.lieu_arrivee || 'Tohannic'}
                                </Text>
                                <View className="bg-[#DCFCE7] px-2.5 py-1 rounded-lg flex-row items-center gap-1">
                                    <Clock color="#15803D" size={12} />
                                    <Text className="text-[#15803D] font-bold text-[11px] capitalize">
                                        {resa.statut || 'Confirmée'}
                                    </Text>
                                </View>
                            </View>

                            <TouchableOpacity
                                onPress={() => validerTrajetRealise(resaId)}
                                className="mt-2 bg-[#15803D] py-2.5 rounded-xl flex-row items-center justify-center gap-1.5"
                            >
                                <Leaf color="#FFFFFF" size={14} strokeWidth={2.2} />
                                <Text className="text-white font-bold text-xs">
                                    Marquer comme effectué (+CO₂)
                                </Text>
                            </TouchableOpacity>
                        </View>
                    );
                })
            )}
        </View>
    );
}