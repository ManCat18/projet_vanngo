import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  Alert,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { offresService, reservationsService } from '../../services/api';
import { Logo } from '../../components/Logo';
import { HeroSearchCard } from '../../components/HeroSearchCard';
import { OffreCard } from '../../components/OffreCard';
import { Offre } from '../../types';

export default function AccueilScreen() {
  const { user } = useAuth();
  const [depart, setDepart] = useState('');
  const [arrivee, setArrivee] = useState('UBS - Campus Tohannic');
  const [offres, setOffres] = useState<Offre[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const chargerOffres = useCallback(async () => {
    try {
      const res = await offresService.getAll();
      setOffres(res.data || []);
    } catch (e) {
      console.error(e);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    chargerOffres();
  }, [chargerOffres]);

  const inverserTrajet = () => {
    setDepart(arrivee);
    setArrivee(depart);
  };

  const lancerRecherche = async () => {
    try {
      const maintenant = new Date().toISOString().slice(0, 19).replace('T', ' ');
      const res = await offresService.rechercher(depart, arrivee, maintenant);
      setOffres(res.data || []);
    } catch (e) {
      Alert.alert('Erreur', 'Impossible de filtrer les trajets.');
    }
  };

  const reinitialiserFiltre = () => {
    setDepart('');
    setArrivee('UBS - Campus Tohannic');
    chargerOffres();
  };

  const handleReserver = async (idOffre: number) => {
    if (!user) return;
    try {
      await reservationsService.reserver(idOffre, user.id_utilisateur);
      Alert.alert('Réservation confirmée', 'Ta place est réservée !');
      chargerOffres();
    } catch (e) {
      Alert.alert('Erreur', 'Réservation impossible.');
    }
  };

  // Formatage dynamique : "AUJOURD'HUI · MERCREDI 2 DÉCEMBRE"
  const dateAujourdhui = new Date()
    .toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    })
    .toUpperCase();

  const initialesUser = `${user?.prenom?.[0] || 'M'}${user?.nom?.[0] || 'C'}`.toUpperCase();

  return (
    <SafeAreaView className="flex-1 bg-[#F8FAFC]">
      <FlatList
        data={offres}
        keyExtractor={(item, index) =>
          item?.id_offre != null ? String(item.id_offre) : `offre-${index}`
        }
        contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              chargerOffres();
            }}
            tintColor="#15803D"
          />
        }
        ListHeaderComponent={
          <View className="mb-4">
            {/* En-tête : Logo + Badge initiales */}
            <View className="flex-row items-center justify-between mb-5">
              <Logo variant="light" size="sm" />
              <View className="w-10 h-10 rounded-xl bg-[#DCFCE7] items-center justify-center">
                <Text className="text-[#15803D] font-extrabold text-xs">
                  {initialesUser}
                </Text>
              </View>
            </View>

            {/* Salutation */}
            <Text className="text-[13px] font-medium text-[#64748B]">Bonjour,</Text>
            <Text className="text-[24px] font-extrabold text-[#0F172A] mb-4">
              {user?.prenom || 'Manon'}
            </Text>

            {/* Carte Hero de recherche */}
            <HeroSearchCard
              depart={depart}
              arrivee={arrivee}
              onChangeDepart={setDepart}
              onChangeArrivee={setArrivee}
              onInverser={inverserTrajet}
              onRechercher={lancerRecherche}
            />

            {/* Sous-titre date + Titre H3 + Lien "Tout voir" */}
            <View className="mt-6 mb-3">
              <Text className="text-[11px] font-bold uppercase tracking-wider text-[#15803D] mb-1">
                AUJOURD'HUI · {dateAujourdhui}
              </Text>
              <View className="flex-row items-center justify-between">
                <Text className="text-[18px] font-bold text-[#0F172A]">
                  Trajets disponibles
                </Text>
                <TouchableOpacity onPress={reinitialiserFiltre}>
                  <Text className="text-xs font-bold text-[#15803D]">
                    Tout voir
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        }
        renderItem={({ item, index }) => (
          <OffreCard offre={item} onReserver={handleReserver} key={item.id_offre?.toString() || `offre-${index}`} />
        )}
        ListEmptyComponent={
          <View className="bg-white border border-[#E2E8F0] rounded-2xl p-6 items-center mt-2">
            <Text className="text-[#0F172A] font-bold text-sm mb-1">
              Aucun trajet disponible
            </Text>
            <Text className="text-[#64748B] text-xs text-center">
              Essaie un autre point de départ ou clique sur « Tout voir ».
            </Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}