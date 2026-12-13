import React, { useState, useEffect, useCallback, useMemo } from 'react';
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
import { OffreCard, comparerOffresParDateHeure } from '../../components/OffreCard';
import { Offre } from '../../types';

function getConducteurId(offre: any): number | null {
  const raw =
    offre?.conducteur_id ??
    offre?.utilisateur_id_utilisateur ??
    offre?.id_conducteur ??
    offre?.id_utilisateur;
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? num : null;
}

export default function AccueilScreen() {
  const { user } = useAuth();
  const [depart, setDepart] = useState('');
  const [arrivee, setArrivee] = useState('UBS - Campus Tohannic');
  const [offres, setOffres] = useState<Offre[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [reservingId, setReservingId] = useState<number | null>(null);

  const userId = user?.id_utilisateur ?? (user as any)?.id;

  const chargerOffres = useCallback(async () => {
    try {
      const res = await offresService.getAll();
      const data = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res?.data?.data)
          ? res.data.data
          : [];
      setOffres([...data].sort(comparerOffresParDateHeure));
    } catch (e) {
      console.error('Erreur chargement offres :', e);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    chargerOffres();
  }, [chargerOffres]);

  const offresTriees = useMemo(() => {
    const liste = Array.isArray(offres) ? offres : [];
    return [...liste].sort(comparerOffresParDateHeure);
  }, [offres]);

  const inverserTrajet = () => {
    setDepart(arrivee);
    setArrivee(depart);
  };

  function normaliserTexteRecherche(valeur?: string): string {
    return String(valeur ?? '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[-–—]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const lancerRecherche = async () => {
    try {
      const dep = normaliserTexteRecherche(depart);
      const arr = normaliserTexteRecherche(arrivee);

      const res = await offresService.getAll();
      const toutes = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res?.data?.data)
          ? res.data.data
          : [];

      const filtrees = toutes.filter((o: any) => {
        const oDep = normaliserTexteRecherche(o?.lieu_depart);
        const oArr = normaliserTexteRecherche(o?.lieu_arrivee);
        const matchDep = !dep || oDep.includes(dep);
        const matchArr = !arr || oArr.includes(arr);
        return matchDep && matchArr;
      });

      setOffres([...filtrees].sort(comparerOffresParDateHeure));
    } catch (e) {
      console.error('Erreur recherche offres :', e);
      Alert.alert('Erreur', 'Impossible de filtrer les trajets.');
    }
  };

  const reinitialiserFiltre = () => {
    setDepart('');
    setArrivee('UBS - Campus Tohannic');
    chargerOffres();
  };

  const handleReserver = async (idOffre: number) => {
    if (!userId) {
      Alert.alert('Connexion requise', 'Reconnecte-toi pour effectuer une réservation.');
      return;
    }

    const offreCible = offresTriees.find(
      (o) => Number((o as any)?.id_offre ?? (o as any)?.id) === idOffre
    );
    const conducteurId = getConducteurId(offreCible);

    if (conducteurId !== null && conducteurId === Number(userId)) {
      Alert.alert(
        'Action interdite',
        'Tu ne peux pas réserver une place sur ton propre trajet.'
      );
      return;
    }

    if (!idOffre || reservingId === idOffre) return;

    setReservingId(idOffre);
    try {
      await reservationsService.reserver(idOffre, userId);
      Alert.alert('Réservation confirmée', 'Ta place est réservée !');
      await chargerOffres();
    } catch (e: any) {
      console.error('Erreur réservation :', e?.response?.data || e);
      const messageServeur =
        e?.response?.data?.error ||
        e?.response?.data?.message ||
        'Réservation impossible.';
      Alert.alert('Erreur', messageServeur);
    } finally {
      setReservingId(null);
    }
  };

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
        data={offresTriees}
        keyExtractor={(item, index) => {
          const rawId = (item as any)?.id_offre ?? (item as any)?.id;
          return rawId != null ? String(rawId) : `offre-${index}`;
        }}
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
              {user?.prenom}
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
        renderItem={({ item, index }) => {
          const estMonTrajet =
            userId != null && getConducteurId(item) === Number(userId);

          return (
            <OffreCard
              offre={item}
              onReserver={handleReserver}
              estMonTrajet={estMonTrajet}
              key={String((item as any)?.id_offre ?? (item as any)?.id ?? `offre-${index}`)}
            />
          );
        }}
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