import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, Alert } from 'react-native';
import { CheckCircle, Clock, Leaf } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { reservationsService, api, historiqueService } from '../services/api';

export function MesReservationsSection() {
    const { user } = useAuth();
    const [reservations, setReservations] = useState<any[]>([]);

    const listeReservations = Array.isArray(reservations) ? reservations : [];
    
    const chargerReservations = useCallback(async () => {
        if (!user) return;
        try {
            const res = await reservationsService.getByUser(user.id_utilisateur);
            setReservations(res.data || []);
        } catch (e) {
            console.error(e);
        }
    }, [user]);

    useEffect(() => {
        chargerReservations();
    }, [chargerReservations]);

    // Enregistre le trajet comme réalisé dans /api/historique (calcule le CO2)
    const validerTrajetRealise = async (idReservation: number) => {
        try {
            await historiqueService.creer({
                reservation_id_reservation: idReservation,
                distance_km: 15,
            });
            Alert.alert(
                'Trajet validé !',
                'Ton économie de CO₂ a été ajoutée à ton tableau de bord Impact.'
            );
            chargerReservations();
        } catch (e) {
            Alert.alert('Info', 'Trajet déjà comptabilisé ou erreur serveur.');
        }
    };

    if (listeReservations.length === 0) return null;

    return (
        <View className="mb-6">
            <Text className="text-[18px] font-bold text-[#0F172A] mb-3">
                Mes réservations
            </Text>

            {listeReservations.map((resa, index) => (
                <View
                    key={resa?.id_reservation != null ? String(resa.id_reservation) : `reservation-${index}`}
                    className="bg-white border border-[#E2E8F0] rounded-2xl p-4 mb-3"
                >
                    <View className="flex-row items-center justify-between mb-2">
                        <Text className="text-[15px] font-bold text-[#0F172A]">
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
                        onPress={() => validerTrajetRealise(resa.id_reservation)}
                        className="mt-2 bg-[#15803D] py-2.5 rounded-xl flex-row items-center justify-center gap-1.5"
                    >
                        <Leaf color="#FFFFFF" size={14} strokeWidth={2.2} />
                        <Text className="text-white font-bold text-xs">
                            Marquer comme effectué (+CO₂)
                        </Text>
                    </TouchableOpacity>
                </View>
            ))}
        </View>
    );
}