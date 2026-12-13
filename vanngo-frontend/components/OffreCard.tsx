import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Offre } from '../types';

interface OffreCardProps {
    offre: Offre;
    onReserver: (idOffre: number) => void;
    disabled?: boolean;
}

function getOffreId(offre: any): number | null {
    const raw = offre?.id_offre ?? offre?.id ?? offre?.offres_id_offres;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : null;
}

function formaterHeureDepart(rawDate: string): string {
    if (!rawDate) return '--:--';
    const normalized = rawDate.includes('T') ? rawDate : rawDate.replace(' ', 'T');
    const parsed = new Date(normalized);
    if (!Number.isNaN(parsed.getTime())) {
        return parsed.toLocaleTimeString('fr-FR', {
            hour: '2-digit',
            minute: '2-digit',
        });
    }
    const timeMatch = rawDate.match(/(\d{2}:\d{2})/);
    return timeMatch ? timeMatch[1] : '--:--';
}

export function OffreCard({ offre, onReserver, disabled = false }: OffreCardProps) {
    const heure = formaterHeureDepart(offre.date_heure_depart);
    const offreId = getOffreId(offre);

    // Génération des initiales (ex: "Louis" + "Martin" -> "LM")
    const initiales = `${offre.prenom?.[0] || ''}${offre.nom?.[0] || ''}`.toUpperCase();
    const placesRestantes = Number(offre.place_disponible ?? 0);
    const dernierePlace = placesRestantes === 1;
    const plusDePlace = placesRestantes <= 0 || offreId === null;

    return (
        <View className="bg-white border border-[#E2E8F0] rounded-2xl p-4 mb-3">
            {/* Ligne supérieure : Badge initiales + Nom/Itinéraire + Heure */}
            <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-3 flex-1 pr-2">
                    {/* Badge carré à initiales (arrondi 12px / rounded-xl) */}
                    <View className="w-11 h-11 rounded-xl bg-[#DCFCE7] items-center justify-center">
                        <Text className="text-[#15803D] font-extrabold text-sm">
                            {initiales || 'VG'}
                        </Text>
                    </View>

                    {/* Identité conducteur & itinéraire synthétique */}
                    <View className="flex-1">
                        <Text className="text-[16px] font-bold text-[#0F172A]" numberOfLines={1}>
                            {offre.prenom} {offre.nom ? `${offre.nom[0]}.` : ''}
                        </Text>
                        <Text className="text-[13px] text-[#64748B] mt-0.5" numberOfLines={1}>
                            {offre.lieu_depart} {'>'} {offre.lieu_arrivee}
                        </Text>
                    </View>
                </View>

                {/* Heure de départ en 18px Bold à droite */}
                <Text className="text-[18px] font-bold text-[#0F172A]">{heure}</Text>
            </View>

            {/* Ligne inférieure : Places disponibles (couleur sémantique si 1 place) + Bouton Réserver */}
            <View className="flex-row items-center justify-between mt-3.5 pt-3 border-t border-[#E2E8F0]">
                <Text
                    className={`text-xs font-semibold ${plusDePlace
                            ? 'text-[#DC2626]'
                            : dernierePlace
                                ? 'text-[#D97706]'
                                : 'text-[#64748B]'
                        }`}
                >
                    {plusDePlace
                        ? 'Complet'
                        : dernierePlace
                            ? '⚠️ Dernière place disponible'
                            : `${placesRestantes} places disponibles`}
                </Text>

                <TouchableOpacity
                    onPress={() => offreId !== null && onReserver(offreId)}
                    disabled={plusDePlace || disabled}
                    activeOpacity={0.85}
                    className={`px-4 py-2 rounded-xl ${plusDePlace || disabled ? 'bg-[#94A3B8]' : 'bg-[#15803D]'
                        }`}
                >
                    <Text className="text-white font-bold text-xs">
                        {plusDePlace ? 'Complet' : 'Réserver'}
                    </Text>
                </TouchableOpacity>
            </View>
        </View>
    );
}