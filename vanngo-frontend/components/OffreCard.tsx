import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Offre } from '../types';

interface OffreCardProps {
    offre: Offre;
    onReserver: (idOffre: number) => void;
    disabled?: boolean;
    estMonTrajet?: boolean;
}

function getOffreId(offre: any): number | null {
    const raw = offre?.id_offre ?? offre?.id ?? offre?.offres_id_offres;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : null;
}

function extraireComposantesDateHeure(rawDate: string): {
    year: number;
    month: number;
    day: number;
    hour: string;
    minute: string;
} | null {
    if (!rawDate) return null;

    const trimmed = rawDate.trim();
    const match = trimmed.match(
        /^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/
    );

    if (match) {
        return {
            year: Number(match[1]),
            month: Number(match[2]),
            day: Number(match[3]),
            hour: match[4] ?? '00',
            minute: match[5] ?? '00',
        };
    }

    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
        const useUtc = trimmed.endsWith('Z') || trimmed.endsWith('+00:00');
        return {
            year: useUtc ? parsed.getUTCFullYear() : parsed.getFullYear(),
            month: (useUtc ? parsed.getUTCMonth() : parsed.getMonth()) + 1,
            day: useUtc ? parsed.getUTCDate() : parsed.getDate(),
            hour: String(useUtc ? parsed.getUTCHours() : parsed.getHours()).padStart(2, '0'),
            minute: String(useUtc ? parsed.getUTCMinutes() : parsed.getMinutes()).padStart(2, '0'),
        };
    }

    return null;
}

function formaterHeureDepart(rawDate: string): string {
    const parts = extraireComposantesDateHeure(rawDate);
    if (parts) {
        return `${parts.hour}:${parts.minute}`;
    }

    const timeMatch = rawDate?.match(/(\d{2}:\d{2})/);
    return timeMatch ? timeMatch[1] : '--:--';
}

function formaterDateDepart(rawDate: string): string {
    const parts = extraireComposantesDateHeure(rawDate);
    if (!parts) return '--/--';

    // Construit la date en UTC à midi pour éviter tout décalage de jour lié au fuseau horaire
    const dateUtcMidi = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12, 0, 0));
    return dateUtcMidi.toLocaleDateString('fr-FR', {
        timeZone: 'UTC',
        weekday: 'short',
        day: '2-digit',
        month: '2-digit',
    });
}

export function comparerOffresParDateHeure(a: any, b: any): number {
    const pa = extraireComposantesDateHeure(String(a?.date_heure_depart ?? ''));
    const pb = extraireComposantesDateHeure(String(b?.date_heure_depart ?? ''));

    if (!pa && !pb) return 0;
    if (!pa) return 1;
    if (!pb) return -1;

    const cleA = `${String(pa.year).padStart(4, '0')}-${String(pa.month).padStart(2, '0')}-${String(pa.day).padStart(2, '0')} ${pa.hour}:${pa.minute}`;
    const cleB = `${String(pb.year).padStart(4, '0')}-${String(pb.month).padStart(2, '0')}-${String(pb.day).padStart(2, '0')} ${pb.hour}:${pb.minute}`;

    return cleA.localeCompare(cleB);
}

export function OffreCard({
    offre,
    onReserver,
    disabled = false,
    estMonTrajet = false,
}: OffreCardProps) {
    const heure = formaterHeureDepart(offre.date_heure_depart);
    const dateLibelle = formaterDateDepart(offre.date_heure_depart);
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
                <View className="items-end">
                    <Text className="text-[18px] font-bold text-[#0F172A]">{heure}</Text>
                    <Text className="text-[13px] text-[#64748B]">{dateLibelle}</Text>
                </View>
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
                    className={`px-4 py-2 rounded-xl ${plusDePlace || disabled
                            ? 'bg-[#94A3B8]'
                            : estMonTrajet
                                ? 'bg-[#64748B]'
                                : 'bg-[#15803D]'
                        }`}
                >
                    <Text className="text-white font-bold text-xs">
                        {plusDePlace ? 'Complet' : estMonTrajet ? 'Ton trajet' : 'Réserver'}
                    </Text>
                </TouchableOpacity>
            </View>
        </View>
    );
}