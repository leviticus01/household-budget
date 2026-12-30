-- This once rearranged the accounts and categories of databases made before 0.6.0, by name. It never
-- applied to a new database, and no release needs it, so it now changes nothing. The file stays
-- because every database counts it among its migrations.
UPDATE `accounts` SET `name` = `name` WHERE 0;
