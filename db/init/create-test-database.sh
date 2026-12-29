#!/bin/bash
# Creates the separate database used by the tests.
# MySQL runs this by itself the first time it starts with an empty volume.
# It is safe to run again.
MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql --protocol=socket -uroot <<SQL
CREATE DATABASE IF NOT EXISTS examforge_test;
GRANT ALL PRIVILEGES ON examforge_test.* TO '$MYSQL_USER'@'%';
SQL
