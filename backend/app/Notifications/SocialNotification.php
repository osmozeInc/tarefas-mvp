<?php

namespace App\Notifications;

use Illuminate\Notifications\Notification;
use NotificationChannels\WebPush\WebPushChannel;
use NotificationChannels\WebPush\WebPushMessage;

/**
 * Notificação genérica do Hub (convites, menções, atribuições, amizades).
 * O formato de toArray() é o mesmo dos registros já gravados com este type.
 */
class SocialNotification extends Notification
{
    public function __construct(
        public string $contextName,
        public string $message,
        public string $url,
    ) {}

    public function via(object $notifiable): array
    {
        return ['database', WebPushChannel::class];
    }

    public function toWebPush(object $notifiable, object $notification): WebPushMessage
    {
        return (new WebPushMessage)
            ->title($this->contextName)
            ->body($this->message)
            ->data(['url' => $this->url]);
    }

    public function toArray(object $notifiable): array
    {
        return [
            'house_name' => $this->contextName,
            'message' => $this->message,
            'url' => $this->url,
        ];
    }
}
