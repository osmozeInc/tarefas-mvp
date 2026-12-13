<?php

namespace App\Enums;

enum HouseRole: string
{
    case OWNER = 'owner';       // Dono (Admin)
    case RESIDENT = 'resident'; // Participante
    case GUEST = 'guest';       // Visitante
}