<?php
// The script lives in /api, so Laravel would treat /api as its base path and drop it.
// Present it as the site-root front controller so /api/... routes match routes/api.php.
$_SERVER['SCRIPT_NAME'] = '/index.php';
$_SERVER['PHP_SELF'] = '/index.php';
require '/home/u571670246/domains/etaxwala.in/public_html/index.php';
