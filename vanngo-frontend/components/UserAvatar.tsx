import React, { useMemo } from 'react';
import { View } from 'react-native';
import {
    Compass,
    Leaf,
    Anchor,
    Car,
    Bike,
    Sun,
} from 'lucide-react-native';

interface AvatarTheme {
    id: string;
    bg: string;
    border: string;
    iconColor: string;
    renderIcon: (color: string, size: number) => React.ReactNode;
}

const AVATAR_THEMES: AvatarTheme[] = [
    {
        id: 'golfe-anchor',
        bg: '#CCEADC',
        border: '#9CE1C2',
        iconColor: '#106646',
        renderIcon: (color, size) => <Anchor color={color} size={size} strokeWidth={2.2} />,
    },
    {
        id: 'eco-leaf',
        bg: '#E7F5EE',
        border: '#18875D',
        iconColor: '#18875D',
        renderIcon: (color, size) => <Leaf color={color} size={size} strokeWidth={2.2} />,
    },
    {
        id: 'vannes-compass',
        bg: '#DBE8F3',
        border: '#93C5FD',
        iconColor: '#0C2744',
        renderIcon: (color, size) => <Compass color={color} size={size} strokeWidth={2.2} />,
    },
    {
        id: 'campus-car',
        bg: '#18875D',
        border: '#9CE1C2',
        iconColor: '#FFFFFF',
        renderIcon: (color, size) => <Car color={color} size={size} strokeWidth={2.2} />,
    },
    {
        id: 'morbihan-sun',
        bg: '#F5E9BD',
        border: '#FDE68A',
        iconColor: '#735A15',
        renderIcon: (color, size) => <Sun color={color} size={size} strokeWidth={2.2} />,
    },
    {
        id: 'soft-mobility',
        bg: '#0C2744',
        border: '#9CE1C2',
        iconColor: '#9CE1C2',
        renderIcon: (color, size) => <Bike color={color} size={size} strokeWidth={2.2} />,
    },
];

interface UserAvatarProps {
    size?: number;
}

export function UserAvatar({ size = 64 }: UserAvatarProps) {
    // Tirage aléatoire à chaque montage / connexion
    const theme = useMemo(() => {
        const randomIndex = Math.floor(Math.random() * AVATAR_THEMES.length);
        return AVATAR_THEMES[randomIndex];
    }, []);

    return (
        <View
            style={{
                width: size,
                height: size,
                borderRadius: Math.round(size * 0.28),
                backgroundColor: theme.bg,
                borderColor: theme.border,
                borderWidth: 2,
            }}
            className="items-center justify-center"
        >
            {theme.renderIcon(theme.iconColor, Math.round(size * 0.45))}
        </View>
    );
}