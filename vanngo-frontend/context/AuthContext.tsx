import React, { createContext, useContext, useState, useEffect } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { Utilisateur } from '../types';

const USER_KEY = 'vanngo_user';
const TOKEN_KEY = 'vanngo_token';

interface AuthContextType {
    user: Utilisateur | null;
    token: string | null;
    signIn: (authPayload: any) => Promise<void>;
    signOut: () => Promise<void>;
    loading: boolean;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

const storage = {
    getItem: async (key: string) =>
        Platform.OS === 'web' ? localStorage.getItem(key) : SecureStore.getItemAsync(key),
    setItem: async (key: string, value: string) =>
        Platform.OS === 'web' ? localStorage.setItem(key, value) : SecureStore.setItemAsync(key, value),
    removeItem: async (key: string) =>
        Platform.OS === 'web' ? localStorage.removeItem(key) : SecureStore.deleteItemAsync(key),
};

export const getAuthToken = () => storage.getItem(TOKEN_KEY);

function extraireUserEtToken(rawData: any): { user: Utilisateur | null; token: string | null } {
    if (!rawData || typeof rawData !== 'object') {
        return { user: null, token: null };
    }

    const token =
        rawData.token ??
        rawData.accessToken ??
        rawData.data?.token ??
        rawData.data?.accessToken ??
        null;

    const source =
        rawData.user ??
        rawData.utilisateur ??
        rawData.data?.user ??
        rawData.data?.utilisateur ??
        rawData.data ??
        rawData;

    if (!source || typeof source !== 'object') {
        return {
            user: null,
            token: typeof token === 'string' && token.length > 0 ? token : null,
        };
    }

    const rawId =
        source.id_utilisateur ??
        source.id ??
        source.utilisateur_id ??
        source.user_id ??
        rawData.id_utilisateur ??
        rawData.id ??
        rawData.utilisateur_id ??
        rawData.user_id;

    const numId = Number(rawId);
    const idValide = Number.isFinite(numId) && numId > 0 ? numId : undefined;

    const userNormalise = {
        ...source,
        ...(idValide !== undefined ? { id_utilisateur: idValide, id: idValide } : {}),
    } as Utilisateur;

    return {
        user: userNormalise,
        token: typeof token === 'string' && token.length > 0 ? token : null,
    };
}

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
    const [user, setUser] = useState<Utilisateur | null>(null);
    const [token, setToken] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        Promise.all([storage.getItem(USER_KEY), storage.getItem(TOKEN_KEY)])
            .then(([savedUser, savedToken]) => {
                if (savedUser) {
                    try {
                        const parsed = JSON.parse(savedUser);
                        const { user: u } = extraireUserEtToken(parsed);
                        setUser(u);
                    } catch {
                        setUser(null);
                    }
                }
                if (savedToken) {
                    setToken(savedToken);
                }
            })
            .finally(() => setLoading(false));
    }, []);

    const signIn = async (authPayload: any) => {
        const { user: u, token: t } = extraireUserEtToken(authPayload);
        setUser(u);
        setToken(t);

        if (u) {
            await storage.setItem(USER_KEY, JSON.stringify(u));
        } else {
            await storage.removeItem(USER_KEY);
        }

        if (t) {
            await storage.setItem(TOKEN_KEY, t);
        } else {
            await storage.removeItem(TOKEN_KEY);
        }
    };

    const signOut = async () => {
        setUser(null);
        setToken(null);
        await Promise.all([storage.removeItem(USER_KEY), storage.removeItem(TOKEN_KEY)]);
    };

    return (
        <AuthContext.Provider value={{ user, token, signIn, signOut, loading }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => useContext(AuthContext);