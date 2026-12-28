# scoreKarate

Application web de score de karaté (kumite) pour les compétitions. Elle fonctionne hors ligne : ouvrez `index.html` dans Chrome ou Edge, sans installation.

## Déroulement d'un combat

1. Dans **Réglages**, saisissez une fois la compétition et le numéro de tatami.
2. Cliquez sur **Écran public**, glissez la fenêtre sur le 2e écran, puis double-cliquez dedans pour le plein écran.
3. Saisissez le combat, les noms et la durée (1:30, 2:00, 3:00 ou personnalisée).
4. **HAJIME / YAME** (ou la touche Espace) démarre et arrête le chrono. Les points s'ajoutent chrono arrêté ou non.
5. À la fin, **Valider le résultat** : le vainqueur est proposé selon le règlement, la table confirme, l'écran public l'affiche.
6. **Combat suivant**.

Chaque point déclenche une courte animation (yuko : poing, waza-ari : pied au corps, ippon : pied à la tête). Elle se désactive dans **Réglages**.

Le bouton **Aide** donne les raccourcis clavier. Tout est sauvegardé dans le navigateur : après une fermeture accidentelle, le combat est restauré chrono arrêté. **Résultats** permet d'exporter un fichier CSV lisible par Excel.

## Règles appliquées

- Cloche à 15 secondes de la fin (modifiable), buzzer à la fin du temps.
- Arrêt automatique à 8 points d'écart ou sur hansoku.
- Égalité : senshu, puis nombre d'ippon, puis de waza-ari, puis hantei. Hikiwake possible en équipes et en poules.
- Pénalités : Chui 1, 2, 3, Hansoku-chui, Hansoku.

Référence : règlement kumite WKF 2024. Vérifiez les adaptations de votre fédération.

## Limites

Pas d'épreuves kata, de tableaux de tirage ni de total par équipe. Chaque tatami utilise son propre ordinateur ; les résultats ne sont pas mis en commun automatiquement.
